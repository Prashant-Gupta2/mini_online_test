import { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import api from "../services/api";

export default function Test() {

  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [attemptId, setAttemptId] = useState(null);
  const [expiresAt, setExpiresAt] = useState(null);
  const [timeLeft, setTimeLeft] = useState(600);

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const starting = useRef(false);
  const navigate = useNavigate();

  // Get logged-in user
  const user = JSON.parse(localStorage.getItem("user") || "null");

  const userId = user?._id || user?.id || user?.userId;

  // Separate storage for every user
  const storageKey = `activeTest_${userId}`;


  // Start or restore test
  useEffect(() => {

    if (!userId) {
      navigate("/login", { replace: true });
      return;
    }

    if (starting.current) return;
    starting.current = true;

    const startTest = async () => {
      try {

        const savedTest = localStorage.getItem(storageKey);

        let data;

        if (savedTest) {

          // Restore previous test
          data = JSON.parse(savedTest);

        } else {

          // Start a new test
          const response = await api.post("/tests/start");

          data = {
            ...response.data,
            answers: {}
          };

          localStorage.setItem(
            storageKey,
            JSON.stringify(data)
          );
        }

        setQuestions(data.questions);
        setAttemptId(data.attemptId);
        setExpiresAt(data.expiresAt);
        setAnswers(data.answers || {});

        // Restore remaining time
        const remaining = Math.max(
          0,
          Math.ceil(
            (new Date(data.expiresAt).getTime() - Date.now()) / 1000
          )
        );

        setTimeLeft(remaining);

      } catch (error) {
        setError("Unable to load test");
      } finally {
        setLoading(false);
      }
    };

    startTest();

  }, [storageKey, userId, navigate]);


  // Manage timer
  useEffect(() => {

    if (!expiresAt) return;

    const updateTimer = () => {

      const remaining = Math.max(
        0,
        Math.ceil(
          (new Date(expiresAt).getTime() - Date.now()) / 1000
        )
      );

      setTimeLeft(remaining);
    };

    updateTimer();

    const timer = setInterval(updateTimer, 1000);

    return () => clearInterval(timer);

  }, [expiresAt]);


  // Select answer without API call
  const selectAnswer = (questionId, index) => {

    if (
      submitting ||
      !attemptId ||
      !expiresAt ||
      Date.now() >= new Date(expiresAt).getTime()
    ) return;

    const updatedAnswers = {
      ...answers,
      [questionId]: index
    };

    const savedTest = {
      questions,
      attemptId,
      expiresAt,
      answers: updatedAnswers
    };

    try {

      localStorage.setItem(
        storageKey,
        JSON.stringify(savedTest)
      );

      setAnswers(updatedAnswers);
      setError("");

    } catch {
      setError("Unable to save answer");
    }
  };


  // Submit test
  const submitTest = async () => {

    if (!attemptId || submitting) return;

    setSubmitting(true);
    setError("");

    try {

      const { data } = await api.post(
        `/tests/${attemptId}/submit`,
        { answers }
      );

      // Remove only current user's test
      localStorage.removeItem(storageKey);

      // Reset all test states
      setTimeLeft(600);
      setExpiresAt(null);
      setQuestions([]);
      setAnswers({});
      setAttemptId(null);

      navigate(`/result/${data._id}`, {
        replace: true
      });

    } catch (error) {
      setError("Submission failed. Please retry.");
    } finally {
      setSubmitting(false);
    }
  };


  // Timer formatting
  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;

  const answeredCount = Object.keys(answers).length;

  const progress = questions.length
    ? (answeredCount / questions.length) * 100
    : 0;


  // Loading state
  if (loading) {
    return (
      <div className="text-center p-10">
        Loading test...
      </div>
    );
  }


  return (
    <div className="max-w-3xl mx-auto p-4 md:p-6">

      {/* Header */}
      <div className="sticky top-0 z-10 bg-white py-4 border-b">

        <div className="flex justify-between items-center">

          <h1 className="text-2xl font-bold">
            Online Test
          </h1>

          {attemptId && (
            <p className={`font-bold text-xl ${
              timeLeft <= 60
                ? "text-red-600"
                : "text-indigo-600"
            }`}>
              {minutes}:{String(seconds).padStart(2, "0")}
            </p>
          )}

        </div>

        <p className="text-sm text-gray-500 mt-3">
          Answered: {answeredCount}/{questions.length}
        </p>

        {/* Progress bar */}
        <div className="w-full bg-gray-200 h-2 rounded-full mt-2">

          <div
            className="bg-indigo-600 h-2 rounded-full transition-all"
            style={{ width: `${progress}%` }}
          />

        </div>

      </div>


      {/* Error message */}
      {error && (
        <p className="bg-red-100 text-red-600 p-3 rounded mt-4">
          {error}
        </p>
      )}


      {/* Time expired */}
      {attemptId && timeLeft === 0 && (
        <p className="bg-yellow-100 text-yellow-800 p-3 rounded mt-4">
          Time is up! Please submit your test.
        </p>
      )}


      {/* Questions */}
      {questions.map((q, i) => (

        <div
          key={q._id}
          className="border border-gray-200 rounded-xl p-5 my-4 shadow-sm"
        >

          <h2 className="font-semibold mb-4">
            {i + 1}. {q.question}
          </h2>

          {q.options.map((option, index) => (

            <label
              key={index}
              className={`flex items-center gap-3 p-3 mb-2
                border rounded-lg cursor-pointer transition ${
                  answers[q._id] === index
                    ? "bg-indigo-50 border-indigo-500"
                    : "border-gray-200 hover:bg-gray-50"
                }`}
            >

              <input
                type="radio"
                name={q._id}
                checked={answers[q._id] === index}
                disabled={submitting || timeLeft === 0}
                onChange={() => selectAnswer(q._id, index)}
                className="accent-indigo-600"
              />

              {option}

            </label>

          ))}

        </div>

      ))}


      {/* Submit button */}
      <button
        disabled={!attemptId || submitting}
        onClick={submitTest}
        className="w-full bg-indigo-600 hover:bg-indigo-700
          text-white px-6 py-3 rounded-lg font-semibold
          disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {submitting ? "Submitting..." : "Submit Test"}
      </button>

    </div>
  );
}