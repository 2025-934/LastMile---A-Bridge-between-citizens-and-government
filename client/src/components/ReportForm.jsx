
import { useState } from "react";
import {
    addDoc,
    collection,
    serverTimestamp,
    Timestamp
} from "firebase/firestore";
import { db } from "../firebase";

export default function ReportForm({ user, onSubmitted }) {
    const [category, setCategory] = useState("Water Supply");
    const [description, setDescription] = useState("");
    const [location, setLocation] = useState("");
    const [voiceLanguage, setVoiceLanguage] = useState("en-IN");
    const [loading, setLoading] = useState(false);
    const [listening, setListening] = useState(false);
    const [classifying, setClassifying] = useState(false);

    // Capture GPS location
    const getLocation = () => {
        if (!navigator.geolocation) {
            alert("Location is not supported by this browser.");
            return;
        }

        navigator.geolocation.getCurrentPosition(
            (position) => {
                setLocation(
                    `${position.coords.latitude}, ${position.coords.longitude}`
                );
                alert("Location captured successfully!");
            },
            () => {
                alert("Unable to get location. Please allow location access.");
            }
        );
    };

    // Multilingual voice input
    const startVoiceInput = () => {
        const SpeechRecognition =
            window.SpeechRecognition || window.webkitSpeechRecognition;

        if (!SpeechRecognition) {
            alert("Voice input is not supported in this browser.");
            return;
        }

        const recognition = new SpeechRecognition();

        recognition.lang = voiceLanguage;
        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;

        recognition.onstart = () => {
            setListening(true);
        };

        recognition.onresult = (event) => {
            const spokenText = event.results[0][0].transcript;

            setDescription((previous) =>
                previous.trim()
                    ? previous + " " + spokenText
                    : spokenText
            );
        };

        recognition.onerror = (event) => {
            console.error("Voice recognition error:", event.error);
            alert("Voice recognition failed. Please try again.");
        };

        recognition.onend = () => {
            setListening(false);
        };

        try {
            recognition.start();
        } catch (error) {
            console.error("Voice input error:", error);
            setListening(false);
            alert("Could not start voice input. Please try again.");
        }
    };

    // AI complaint classification
    const classifyComplaint = async () => {
        if (!description.trim()) {
            alert("Please describe your problem first.");
            return;
        }

        setClassifying(true);

        const controller = new AbortController();

        const timeout = setTimeout(() => {
            controller.abort();
        }, 30000);

        try {
            const API_URL =
                import.meta.env.VITE_API_URL || "http://localhost:5000";

            const response = await fetch(`${API_URL}/api/classify`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    description: description.trim()
                }),
                signal: controller.signal
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Classification failed.");
            }

            if (!data.category) {
                throw new Error("AI did not return a category.");
            }

            setCategory(data.category);

            alert(`AI detected category: ${data.category}`);

        } catch (error) {
            console.error("Classification error:", error);

            if (error.name === "AbortError") {
                alert("AI is taking too long. Please try again.");
            } else {
                alert("Unable to classify complaint: " + error.message);
            }

        } finally {
            clearTimeout(timeout);
            setClassifying(false);
        }
    };

    // Submit complaint to Firebase
    const submitReport = async (e) => {
        e.preventDefault();

        if (!description.trim()) {
            alert("Please describe your problem.");
            return;
        }

        if (!user) {
            alert("Please log in before submitting.");
            return;
        }

        setLoading(true);

        try {
            const deadline = Timestamp.fromMillis(
                Date.now() + 72 * 60 * 60 * 1000
            );

            await addDoc(collection(db, "reports"), {
                userId: user.uid,
                userEmail: user.email,
                category,
                description: description.trim(),
                location,
                status: "Not Yet Started",
                department: category,
                createdAt: serverTimestamp(),
                deadlineAt: deadline
            });

            alert(
                "Your report was submitted successfully! Resolution deadline: 72 hours."
            );

            setDescription("");
            setLocation("");
            setCategory("Water Supply");

            if (onSubmitted) {
                onSubmitted();
            }

        } catch (error) {
            console.error("Report submission error:", error);
            alert("Error submitting report: " + error.message);

        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="report-card">
            <h2>Raise a New Problem</h2>

            <form onSubmit={submitReport}>
                <label>Problem Category</label>

                <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    disabled={loading || classifying}
                >
                    <option>Water Supply</option>
                    <option>Electricity</option>
                    <option>Roads</option>
                    <option>Sanitation</option>
                    <option>Streetlights</option>
                    <option>Drainage</option>
                    <option>Other</option>
                </select>

                <label>Describe Your Problem</label>

                <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Explain the public service problem..."
                    required
                />

                <label>Select Voice Reporting Language</label>

                <select
                    value={voiceLanguage}
                    onChange={(e) => setVoiceLanguage(e.target.value)}
                >
                    <option value="en-IN">English</option>
                    <option value="te-IN">తెలుగు (Telugu)</option>
                    <option value="hi-IN">हिन्दी (Hindi)</option>
                </select>

                <button
                    type="button"
                    onClick={startVoiceInput}
                    disabled={listening || loading || classifying}
                >
                    {listening ? "🎤 Listening..." : "🎤 Report by Voice"}
                </button>

                <button
                    type="button"
                    onClick={classifyComplaint}
                    disabled={classifying || loading || listening}
                >
                    {classifying
                        ? "🤖 Analysing Complaint..."
                        : "🤖 Suggest Category with AI"}
                </button>

                <p className="sla-notice">
                    AI suggests a category. Please review it before submitting.
                </p>

                <button
                    type="button"
                    onClick={getLocation}
                    disabled={loading}
                >
                    📍 Capture My Location
                </button>

                {location && <p>Location: {location}</p>}

                <p className="sla-notice">
                    ⏱️ Expected resolution deadline: Within 72 hours of submission.
                </p>

                <button type="submit" disabled={loading || classifying}>
                    {loading ? "Submitting..." : "Submit Report"}
                </button>
            </form>
        </div>
    );
}
