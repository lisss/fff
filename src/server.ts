import "dotenv/config";
import express from "express";
import { suggestTimes } from "./index.js";
import { EmailMessage } from "./types/EmailMessage.js";
import { calendarEvents } from "./calendarEvents.js";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "../public")));

app.post("/api/suggest-times", async (req, res) => {
  try {
    const {
      emailBody,
      emailSubject,
      fromEmail,
      fromName,
      userEmail,
    } = req.body;

    if (!emailBody || !userEmail) {
      return res.status(400).json({
        error: "Missing required fields: emailBody and userEmail are required",
      });
    }

    const meetingProposalEmailMessage: EmailMessage = {
      threadId: "web-request",
      isFirstInThread: true,
      providerEmailId: "web-request",
      to: [{ address: userEmail, name: "" }],
      from: {
        address: fromEmail || "sender@example.com",
        name: fromName || "Sender",
      },
      cc: [],
      bcc: [],
      content: emailBody,
      fullBody: emailBody,
      isDraft: false,
      isSpam: false,
      messageId: "<web-request>",
      forwardedContent: undefined,
      hasDoctypeHtml: false,
      subject: emailSubject || "Meeting Proposal",
      sentAt: new Date(),
      attachmentData: [],
      hasUnsubscribeLink: false,
      headers: [],
      folderIds: [],
      categoryIds: [],
      isRead: false,
      toEmailAddresses: [userEmail],
      ccEmailAddresses: [],
    };

    const slots = await suggestTimes({
      meetingProposalEmailMessage,
      calendarEvents,
      userEmail,
    });

    res.json({
      success: true,
      slots: slots.map((slot) => ({
        startsAt: slot.startsAt.toISOString(),
        endsAt: slot.endsAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error("Error suggesting times:", error);
    res.status(500).json({
      error: "Failed to suggest times",
      message: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

app.listen(PORT, () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
  console.log(`📧 Meeting Time Suggester is ready!`);
});

