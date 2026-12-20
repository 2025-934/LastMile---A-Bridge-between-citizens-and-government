
import { useState } from "react";
import "./Chatbot.css";

export default function Chatbot() {
    const [isOpen, setIsOpen] = useState(false);
    const [message, setMessage] = useState("");
    const [loading, setLoading] = useState(false);

    const [messages, setMessages] = useState([
        {
            sender: "bot",
            text: "Hello! 👋 Welcome to LastMile. I'm your AI assistant. How can I help you today?"
        }
    ]);

    const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

    const sendMessage = async () => {
        if (!message.trim() || loading) return;

        const userMessage = message.trim();

        setMessages(prev => [
            ...prev,
            { sender: "user", text: userMessage }
        ]);

        setMessage("");
        setLoading(true);

        try {
            const response = await fetch(`${API_URL}/api/chat`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    message: userMessage
                })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Something went wrong.");
            }

            setMessages(prev => [
                ...prev,
                { sender: "bot", text: data.reply }
            ]);

        } catch (error) {
            console.error("Chatbot error:", error);

            setMessages(prev => [
                ...prev,
                {
                    sender: "bot",
                    text: "Sorry! I'm unable to connect right now. Please try again."
                }
            ]);
        } finally {
            setLoading(false);
        }
    };

    const handleKeyDown = (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    };

    return (
        <div className="chatbot-container">

            {isOpen && (
                <div className="chatbot-window">

                    <div className="chatbot-header">
                        <div>
                            <h3>LastMile Assistant</h3>
                            <span>● Online</span>
                        </div>

                        <button
                            className="chatbot-close"
                            onClick={() => setIsOpen(false)}
                        >
                            ×
                        </button>
                    </div>

                    <div className="chatbot-messages">
                        {messages.map((msg, index) => (
                            <div
                                key={index}
                                className={`chat-message ${msg.sender}`}
                            >
                                {msg.text}
                            </div>
                        ))}

                        {loading && (
                            <div className="chat-message bot">
                                Typing...
                            </div>
                        )}
                    </div>

                    <div className="chatbot-input-area">
                        <textarea
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            onKeyDown={handleKeyDown}
                            placeholder="Ask something about LastMile..."
                            rows="1"
                        />

                        <button
                            onClick={sendMessage}
                            disabled={loading || !message.trim()}
                        >
                            Send
                        </button>
                    </div>

                </div>
            )}

            <button
                className="chatbot-toggle"
                onClick={() => setIsOpen(!isOpen)}
                aria-label={isOpen ? "Close chatbot" : "Open chatbot"}
            >
                {isOpen ? "×" : "💬"}
            </button>

        </div>
    );
}
