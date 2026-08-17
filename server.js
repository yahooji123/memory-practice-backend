// ============================================================
// IMPORTS
// ============================================================

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
require("dotenv").config();

const app = express();

// ============================================================
// MIDDLEWARE
// ============================================================

app.use(cors());
app.use(express.json({ limit: "5mb" }));

// ============================================================
// CONFIG
// ============================================================

const PORT = process.env.PORT || 5000;

const MONGODB_URI =
  process.env.MONGODB_URI ||
  "mongodb://127.0.0.1:27017/memory_practice_app";

// ============================================================
// QUESTION SCHEMA
// ============================================================

const questionSchema = new mongoose.Schema(
  {
    category: {
      type: String,
      required: true,
      trim: true,
    },

    hindi: {
      type: String,
      required: true,
      trim: true,
    },

    english: {
      type: String,
      required: true,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

const Question = mongoose.model("Question", questionSchema);

// ============================================================
// CHEAT SHEET SCHEMA
// ============================================================

const cheatSheetSchema = new mongoose.Schema(
  {
    category: {
      type: String,
      required: true,
      trim: true,
      unique: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
    },

    content: {
      type: String,
      required: true,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

const CheatSheet = mongoose.model(
  "CheatSheet",
  cheatSheetSchema
);

// ============================================================
// HELPER FUNCTION
// ============================================================

const cleanString = (value) => {
  return String(value || "").trim();
};

// ============================================================
// MONGODB CONNECTION (CACHED FOR VERCEL)
// ============================================================

let cachedConnection = null;

const connectToDatabase = async () => {
  if (cachedConnection) {
    console.log("Using cached MongoDB connection");
    return cachedConnection;
  }

  try {
    const connection = await mongoose.connect(MONGODB_URI, {
      serverSelectionTimeoutMS: 5000,
      maxPoolSize: 10,
      minPoolSize: 2,
      socketTimeoutMS: 45000,
      family: 4,
    });

    cachedConnection = connection;
    console.log("MongoDB Connected Successfully ✅");
    console.log(`Database: ${mongoose.connection.name}`);
    return connection;
  } catch (error) {
    console.error("MongoDB Connection Error ❌:", error.message);
    throw error;
  }
};

// ============================================================
// ROOT API
// ============================================================

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Memory Practice App API is running 🚀",
  });
});

// ============================================================
// HEALTH CHECK
// ============================================================

app.get("/api/health", async (req, res) => {
  try {
    await connectToDatabase();
    
    res.json({
      success: true,
      message: "Server is healthy",
      mongodb:
        mongoose.connection.readyState === 1
          ? "Connected"
          : "Disconnected",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "MongoDB connection failed",
    });
  }
});

// ============================================================
// GET DASHBOARD STATS
//
// GET /api/stats
// ============================================================

app.get("/api/stats", async (req, res) => {
  try {
    await connectToDatabase();
    
    const totalQuestions = await Question.countDocuments();

    const categories = await Question.distinct("category");

    const totalCheatSheets =
      await CheatSheet.countDocuments();

    res.json({
      success: true,

      stats: {
        totalQuestions,
        totalCategories: categories.length,
        totalCheatSheets,
      },
    });
  } catch (error) {
    console.error("GET STATS ERROR:", error);

    res.status(500).json({
      success: false,
      message: "Failed to get statistics",
    });
  }
});

// ============================================================
// GET ALL QUESTIONS
//
// GET /api/questions
//
// Optional:
// GET /api/questions?category=Present%20Indefinite
// ============================================================

app.get("/api/questions", async (req, res) => {
  try {
    await connectToDatabase();
    
    const category = cleanString(req.query.category);

    const filter = {};

    if (
      category &&
      category.toLowerCase() !== "all"
    ) {
      filter.category = category;
    }

    const questions = await Question.find(filter).sort({
      createdAt: 1,
    });

    res.json({
      success: true,
      total: questions.length,
      questions,
    });
  } catch (error) {
    console.error("GET QUESTIONS ERROR:", error);

    res.status(500).json({
      success: false,
      message: "Failed to get questions",
    });
  }
});

// ============================================================
// GET ONE QUESTION
//
// GET /api/questions/:id
// ============================================================

app.get("/api/questions/:id", async (req, res) => {
  try {
    await connectToDatabase();
    
    const question = await Question.findById(req.params.id);

    if (!question) {
      return res.status(404).json({
        success: false,
        message: "Question not found",
      });
    }

    res.json({
      success: true,
      question,
    });
  } catch (error) {
    console.error("GET ONE QUESTION ERROR:", error);

    res.status(500).json({
      success: false,
      message: "Failed to get question",
    });
  }
});

// ============================================================
// GET ALL CATEGORIES WITH QUESTION COUNTS
//
// GET /api/categories
// ============================================================

app.get("/api/categories", async (req, res) => {
  try {
    await connectToDatabase();
    
    const categories = await Question.aggregate([
      {
        $group: {
          _id: "$category",
          count: {
            $sum: 1,
          },
        },
      },

      {
        $project: {
          _id: 0,
          category: "$_id",
          count: 1,
        },
      },

      {
        $sort: {
          category: 1,
        },
      },
    ]);

    const totalQuestions = categories.reduce(
      (total, item) => total + item.count,
      0
    );

    res.json({
      success: true,

      totalQuestions,

      categories: [
        {
          category: "All Categories",
          count: totalQuestions,
        },

        ...categories,
      ],
    });
  } catch (error) {
    console.error("GET CATEGORIES ERROR:", error);

    res.status(500).json({
      success: false,
      message: "Failed to get categories",
    });
  }
});

// ============================================================
// ADD ONE QUESTION
//
// POST /api/questions
//
// BODY:
// {
//   "category": "Present Indefinite",
//   "hindi": "मैं रोज़ पढ़ता हूँ।",
//   "english": "I study every day."
// }
// ============================================================

app.post("/api/questions", async (req, res) => {
  try {
    await connectToDatabase();
    
    const category = cleanString(req.body.category);
    const hindi = cleanString(req.body.hindi);
    const english = cleanString(req.body.english);

    if (!category || !hindi || !english) {
      return res.status(400).json({
        success: false,
        message:
          "Category, Hindi and English are required",
      });
    }

    const question = await Question.create({
      category,
      hindi,
      english,
    });

    res.status(201).json({
      success: true,
      message: "Question added successfully",
      question,
    });
  } catch (error) {
    console.error("ADD QUESTION ERROR:", error);

    res.status(500).json({
      success: false,
      message: "Failed to add question",
    });
  }
});

// ============================================================
// ADD MULTIPLE QUESTIONS
//
// POST /api/questions/bulk
//
// BODY:
// {
//   "questions": [
//     {
//       "category": "Present Indefinite",
//       "hindi": "मैं रोज़ पढ़ता हूँ।",
//       "english": "I study every day."
//     },
//     {
//       "category": "Present Indefinite",
//       "hindi": "वह स्कूल जाता है।",
//       "english": "He goes to school."
//     }
//   ]
// }
//
// IMPORTANT:
// Old questions remain.
// New questions are added.
// ============================================================

app.post("/api/questions/bulk", async (req, res) => {
  try {
    await connectToDatabase();
    
    const questions = req.body.questions;

    if (!Array.isArray(questions)) {
      return res.status(400).json({
        success: false,
        message: "questions must be an array",
      });
    }

    if (questions.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No questions provided",
      });
    }

    const validQuestions = [];

    const invalidRows = [];

    questions.forEach((item, index) => {
      const category = cleanString(item.category);
      const hindi = cleanString(item.hindi);
      const english = cleanString(item.english);

      if (!category || !hindi || !english) {
        invalidRows.push(index + 1);

        return;
      }

      validQuestions.push({
        category,
        hindi,
        english,
      });
    });

    if (validQuestions.length === 0) {
      return res.status(400).json({
        success: false,
        message:
          "No valid questions found. Every question needs category, Hindi and English.",
        invalidRows,
      });
    }

    const insertedQuestions =
      await Question.insertMany(validQuestions);

    res.status(201).json({
      success: true,

      message: `${insertedQuestions.length} question(s) added successfully`,

      added: insertedQuestions.length,

      invalidRows,

      questions: insertedQuestions,
    });
  } catch (error) {
    console.error("BULK ADD QUESTIONS ERROR:", error);

    res.status(500).json({
      success: false,
      message: "Failed to add questions",
    });
  }
});

// ============================================================
// UPDATE ONE QUESTION
//
// PUT /api/questions/:id
//
// BODY:
// {
//   "category": "Present Indefinite",
//   "hindi": "मैं रोज़ पढ़ता हूँ।",
//   "english": "I study every day."
// }
// ============================================================

app.put("/api/questions/:id", async (req, res) => {
  try {
    await connectToDatabase();
    
    const category = cleanString(req.body.category);
    const hindi = cleanString(req.body.hindi);
    const english = cleanString(req.body.english);

    if (!category || !hindi || !english) {
      return res.status(400).json({
        success: false,
        message:
          "Category, Hindi and English are required",
      });
    }

    const question =
      await Question.findByIdAndUpdate(
        req.params.id,
        {
          category,
          hindi,
          english,
        },
        {
          new: true,
          runValidators: true,
        }
      );

    if (!question) {
      return res.status(404).json({
        success: false,
        message: "Question not found",
      });
    }

    res.json({
      success: true,
      message: "Question updated successfully",
      question,
    });
  } catch (error) {
    console.error("UPDATE QUESTION ERROR:", error);

    res.status(500).json({
      success: false,
      message: "Failed to update question",
    });
  }
});

// ============================================================
// DELETE ONE QUESTION
//
// DELETE /api/questions/:id
// ============================================================

app.delete("/api/questions/:id", async (req, res) => {
  try {
    await connectToDatabase();
    
    const question =
      await Question.findByIdAndDelete(req.params.id);

    if (!question) {
      return res.status(404).json({
        success: false,
        message: "Question not found",
      });
    }

    res.json({
      success: true,
      message: "Question deleted successfully",
      deletedQuestion: question,
    });
  } catch (error) {
    console.error("DELETE QUESTION ERROR:", error);

    res.status(500).json({
      success: false,
      message: "Failed to delete question",
    });
  }
});

// ============================================================
// DELETE ALL QUESTIONS OF ONE CATEGORY
//
// DELETE /api/questions/category/:category
//
// Example:
// DELETE /api/questions/category/Present%20Indefinite
// ============================================================

app.delete(
  "/api/questions/category/:category",
  async (req, res) => {
    try {
      await connectToDatabase();
      
      const category = cleanString(
        decodeURIComponent(req.params.category)
      );

      if (!category) {
        return res.status(400).json({
          success: false,
          message: "Category is required",
        });
      }

      const result = await Question.deleteMany({
        category,
      });

      res.json({
        success: true,

        message: `${result.deletedCount} question(s) deleted from ${category}`,

        deletedCount: result.deletedCount,
      });
    } catch (error) {
      console.error(
        "DELETE CATEGORY QUESTIONS ERROR:",
        error
      );

      res.status(500).json({
        success: false,
        message: "Failed to delete category questions",
      });
    }
  }
);

// ============================================================
// DELETE ALL QUESTIONS
//
// DELETE /api/questions
// ============================================================

app.delete("/api/questions", async (req, res) => {
  try {
    await connectToDatabase();
    
    const result = await Question.deleteMany({});

    res.json({
      success: true,

      message: `All ${result.deletedCount} question(s) deleted successfully`,

      deletedCount: result.deletedCount,
    });
  } catch (error) {
    console.error("DELETE ALL QUESTIONS ERROR:", error);

    res.status(500).json({
      success: false,
      message: "Failed to delete all questions",
    });
  }
});

// ============================================================
// GET ALL CHEAT SHEETS
//
// GET /api/cheatsheets
// ============================================================

app.get("/api/cheatsheets", async (req, res) => {
  try {
    await connectToDatabase();
    
    const cheatSheets = await CheatSheet.find().sort({
      category: 1,
    });

    res.json({
      success: true,
      total: cheatSheets.length,
      cheatSheets,
    });
  } catch (error) {
    console.error("GET CHEAT SHEETS ERROR:", error);

    res.status(500).json({
      success: false,
      message: "Failed to get cheat sheets",
    });
  }
});

// ============================================================
// GET CHEAT SHEET BY CATEGORY
//
// GET /api/cheatsheets/category/:category
//
// Example:
// GET /api/cheatsheets/category/Present%20Indefinite
// ============================================================

app.get(
  "/api/cheatsheets/category/:category",
  async (req, res) => {
    try {
      await connectToDatabase();
      
      const category = cleanString(
        decodeURIComponent(req.params.category)
      );

      const cheatSheet = await CheatSheet.findOne({
        category,
      });

      if (!cheatSheet) {
        return res.status(404).json({
          success: false,
          message:
            "No cheat sheet found for this category",
        });
      }

      res.json({
        success: true,
        cheatSheet,
      });
    } catch (error) {
      console.error(
        "GET CATEGORY CHEAT SHEET ERROR:",
        error
      );

      res.status(500).json({
        success: false,
        message: "Failed to get cheat sheet",
      });
    }
  }
);

// ============================================================
// ADD CHEAT SHEET
//
// POST /api/cheatsheets
//
// BODY:
// {
//   "category": "Present Indefinite",
//   "title": "Present Indefinite Rules",
//   "content": "I/We/You/They + V1\nHe/She/It + V1+s/es"
// }
// ============================================================

app.post("/api/cheatsheets", async (req, res) => {
  try {
    await connectToDatabase();
    
    const category = cleanString(req.body.category);
    const title = cleanString(req.body.title);
    const content = cleanString(req.body.content);

    if (!category || !title || !content) {
      return res.status(400).json({
        success: false,
        message:
          "Category, title and content are required",
      });
    }

    const existingCheatSheet =
      await CheatSheet.findOne({
        category,
      });

    if (existingCheatSheet) {
      return res.status(409).json({
        success: false,
        message:
          "A cheat sheet already exists for this category. Use PUT to update it.",
      });
    }

    const cheatSheet = await CheatSheet.create({
      category,
      title,
      content,
    });

    res.status(201).json({
      success: true,
      message: "Cheat sheet added successfully",
      cheatSheet,
    });
  } catch (error) {
    console.error("ADD CHEAT SHEET ERROR:", error);

    res.status(500).json({
      success: false,
      message: "Failed to add cheat sheet",
    });
  }
});

// ============================================================
// UPDATE / CREATE CHEAT SHEET
//
// PUT /api/cheatsheets/:category
//
// If it exists -> update
// If it doesn't exist -> create
//
// BODY:
// {
//   "title": "Present Indefinite Rules",
//   "content": "Your rules here"
// }
// ============================================================

app.put(
  "/api/cheatsheets/:category",
  async (req, res) => {
    try {
      await connectToDatabase();
      
      const category = cleanString(
        decodeURIComponent(req.params.category)
      );

      const title = cleanString(req.body.title);
      const content = cleanString(req.body.content);

      if (!category || !title || !content) {
        return res.status(400).json({
          success: false,
          message:
            "Category, title and content are required",
        });
      }

      const cheatSheet =
        await CheatSheet.findOneAndUpdate(
          {
            category,
          },
          {
            category,
            title,
            content,
          },
          {
            new: true,
            upsert: true,
            runValidators: true,
          }
        );

      res.json({
        success: true,
        message:
          "Cheat sheet saved successfully",
        cheatSheet,
      });
    } catch (error) {
      console.error(
        "UPDATE CHEAT SHEET ERROR:",
        error
      );

      res.status(500).json({
        success: false,
        message: "Failed to save cheat sheet",
      });
    }
  }
);

// ============================================================
// DELETE ONE CHEAT SHEET
//
// DELETE /api/cheatsheets/:id
// ============================================================

app.delete(
  "/api/cheatsheets/:id",
  async (req, res) => {
    try {
      await connectToDatabase();
      
      const cheatSheet =
        await CheatSheet.findByIdAndDelete(
          req.params.id
        );

      if (!cheatSheet) {
        return res.status(404).json({
          success: false,
          message: "Cheat sheet not found",
        });
      }

      res.json({
        success: true,
        message:
          "Cheat sheet deleted successfully",
      });
    } catch (error) {
      console.error(
        "DELETE CHEAT SHEET ERROR:",
        error
      );

      res.status(500).json({
        success: false,
        message: "Failed to delete cheat sheet",
      });
    }
  }
);

// ============================================================
// 404 ROUTE
// ============================================================

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// ============================================================
// GLOBAL ERROR HANDLER
// ============================================================

app.use((error, req, res, next) => {
  console.error("GLOBAL ERROR:", error);

  res.status(500).json({
    success: false,
    message: "Internal server error",
  });
});

// ============================================================
// EXPORT FOR VERCEL
// ============================================================

module.exports = app;

// ============================================================
// LOCAL DEVELOPMENT ONLY
// ============================================================

if (process.env.NODE_ENV !== "production") {
  const startServer = async () => {
    try {
      await connectToDatabase();
      
      app.listen(PORT, "0.0.0.0", () => {
        console.log("========================================");
        console.log("Memory Practice Server Running 🚀");
        console.log(`Port: ${PORT}`);
        console.log(`Local: http://localhost:${PORT}`);
        console.log("========================================");
      });
    } catch (error) {
      console.error("MongoDB Connection Error ❌");
      console.error(error.message);
      process.exit(1);
    }
  };

  startServer();
}