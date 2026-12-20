
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Gemini AI client
let genAI;

async function getGeminiClient() {
    if (!genAI) {
        const { GoogleGenAI } = await import("@google/genai");

        genAI = new GoogleGenAI({
            apiKey: process.env.GEMINI_API_KEY
        });
    }

    return genAI;
}

// Allowed complaint categories
const categories = [
    "Water Supply",
    "Electricity",
    "Roads",
    "Sanitation",
    "Streetlights",
    "Drainage",
    "Other"
];

// Home route
app.get("/", (req, res) => {
    res.send("Welcome to LastMile Backend!");
});

// Health check API
app.get("/api/health", (req, res) => {
    res.json({
        message: "LastMile server is running!",
        status: "success"
    });
});

// LastMile AI Chatbot API
app.post("/api/chat", async (req, res) => {
    try {
        const { message } = req.body;

        if (!message || typeof message !== "string" || !message.trim()) {
            return res.status(400).json({
                error: "Please enter a message."
            });
        }

        if (message.length > 2000) {
            return res.status(400).json({
                error: "Message is too long."
            });
        }

        if (!process.env.GEMINI_API_KEY) {
            return res.status(500).json({
                error: "Gemini API key is not configured."
            });
        }

        const ai = await getGeminiClient();

        const prompt = `
You are the official AI assistant of LastMile.

LastMile is a public service monitoring platform where citizens
can report problems related to:
- Water supply
- Electricity
- Roads
- Streetlights
- Sanitation

Your responsibilities:
1. Help citizens understand how to report public problems.
2. Explain how complaint tracking works.
3. Explain complaint statuses:
   - Not Yet Started
   - In Progress
   - Closed
4. Guide users through the LastMile platform.
5. Help officers understand complaint management.
6. Answer questions politely and simply.

Important rules:
- Be friendly, professional and concise.
- Do not invent complaint IDs, updates or resolutions.
- You cannot access live complaint records yet.
- Never claim that a complaint has been submitted.
- If you do not know an answer, say so honestly.
- Keep responses relevant to LastMile.

User message: ${message.trim()}
`;

        const response = await ai.models.generateContent({
            model: "gemini-3.8-flash",
            contents: prompt
        });

        res.json({
            reply: response.text || "Sorry, I couldn't generate a response."
        });

    } catch (error) {
        console.error("Chatbot error:", error);

        res.status(500).json({
            error: "The chatbot is temporarily unavailable. Please try again."
        });
    }
});

// AI Complaint Classification API
app.post("/api/classify", async (req, res) => {
    try {
        const { description } = req.body;

        if (
            !description ||
            typeof description !== "string" ||
            !description.trim()
        ) {
            return res.status(400).json({
                error: "Please provide a complaint description."
            });
        }

        if (description.length > 2000) {
            return res.status(400).json({
                error: "Complaint description is too long."
            });
        }

        if (!process.env.GEMINI_API_KEY) {
            return res.status(500).json({
                error: "Gemini API key is not configured."
            });
        }

        const ai = await getGeminiClient();

        const prompt = `
You are an AI complaint classification system for LastMile.

Read the citizen's public service complaint and identify
the most appropriate category.

Choose exactly ONE category from this list:
${categories.join(", ")}

Rules:
- Water supply problems -> Water Supply
- Power supply problems -> Electricity
- Damaged roads and potholes -> Roads
- Garbage and waste collection -> Sanitation
- Broken or non-working street lights -> Streetlights
- Blocked drains and drainage overflow -> Drainage
- If no category matches -> Other
- Understand complaints written in English, Telugu or Hindi.
- Return ONLY the exact category name.
- Do not translate or explain the answer.

Citizen complaint:
${description.trim()}
`;

        const response = await ai.models.generateContent({
            model: "gemini-3.8-flash",
            contents: prompt
        });

        const detectedCategory = (response.text || "").trim();

        const matchedCategory = categories.find(
            category =>
                category.toLowerCase() === detectedCategory.toLowerCase()
        );

        res.json({
            success: true,
            category: matchedCategory || "Other",
            message: "Complaint classified successfully."
        });

    } catch (error) {
        console.error("Classification error:", error);

        res.status(500).json({
            error: "Unable to classify complaint. Please try again."
        });
    }
});

// Start server
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`LastMile backend running on port ${PORT}`);
});
