import { suggestTimes } from './src/index.js';
import { calendarEvents } from './src/calendarEvents.js';

const testEmail = {
  threadId: "test",
  isFirstInThread: true,
  providerEmailId: "test",
  to: [{ address: "matt.ffrench@fyxer.com", name: "Matt Ffrench" }],
  from: { address: "serafin@fyxer.com", name: "Serafin" },
  cc: [],
  bcc: [],
  content: "",
  fullBody: "Are you free for 30 minutes on Wednesday afternoon or Fri 9am–1pm for a planning session?",
  isDraft: false,
  isSpam: false,
  messageId: "<test>",
  forwardedContent: undefined,
  hasDoctypeHtml: false,
  subject: "Meeting Proposal",
  sentAt: new Date(),
  attachmentData: [],
  hasUnsubscribeLink: false,
  headers: [],
  folderIds: [],
  categoryIds: [],
  isRead: false,
  toEmailAddresses: ["matt.ffrench@fyxer.com"],
  ccEmailAddresses: [],
};

console.log("Testing email:", testEmail.fullBody);
console.log("\n");

suggestTimes({
  meetingProposalEmailMessage: testEmail,
  calendarEvents,
  userEmail: "matt.ffrench@fyxer.com",
}).then((slots) => {
  console.log("\n=== SUGGESTED SLOTS ===");
  if (slots.length === 0) {
    console.log("No slots found");
  } else {
    slots.forEach((slot, i) => {
      const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
      // Check day in PST (America/Los_Angeles)
      const slotInPST = new Date(slot.startsAt.toLocaleString("en-US", { timeZone: "America/Los_Angeles" }));
      const dayName = dayNames[slotInPST.getDay()];
      const timeInPST = slot.startsAt.toLocaleString("en-US", { timeZone: "America/Los_Angeles", hour: 'numeric', minute: '2-digit', hour12: true });
      console.log(`Slot ${i + 1}: ${dayName} at ${timeInPST} PST (${slot.startsAt.toISOString()})`);
    });
    
    // Check if any slots are on Thursday
    const thursdaySlots = slots.filter(slot => {
      const slotInPST = new Date(slot.startsAt.toLocaleString("en-US", { timeZone: "America/Los_Angeles" }));
      return slotInPST.getDay() === 4; // Thursday
    });
    
    if (thursdaySlots.length > 0) {
      console.log(`\n❌ ERROR: Found ${thursdaySlots.length} slots on Thursday!`);
      console.log("Expected only Wednesday or Friday slots.");
    } else {
      console.log(`\n✅ All slots are on Wednesday or Friday`);
    }
  }
}).catch(console.error);

