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

console.log("Testing:", testEmail.fullBody);
console.log("Expected: ONLY Wednesday afternoon OR Friday 9am-1pm slots\n");

suggestTimes({
  meetingProposalEmailMessage: testEmail,
  calendarEvents,
  userEmail: "matt.ffrench@fyxer.com",
}).then((slots) => {
  console.log("\n=== RETURNED SLOTS ===");
  const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  
  slots.forEach((slot, i) => {
    // Check day in PST
    const slotInPST = new Date(slot.startsAt.toLocaleString("en-US", { timeZone: "America/Los_Angeles" }));
    const dayName = dayNames[slotInPST.getDay()];
    const timeInPST = slot.startsAt.toLocaleString("en-US", { 
      timeZone: "America/Los_Angeles", 
      hour: 'numeric', 
      minute: '2-digit', 
      hour12: true 
    });
    console.log(`Slot ${i + 1}: ${dayName} at ${timeInPST} PST`);
    
    if (dayName === "Thursday") {
      console.log(`  ❌ ERROR: This is a THURSDAY slot! Should NOT be here!`);
    }
  });
  
  const thursdaySlots = slots.filter(slot => {
    const slotInPST = new Date(slot.startsAt.toLocaleString("en-US", { timeZone: "America/Los_Angeles" }));
    return slotInPST.getDay() === 4; // Thursday
  });
  
  if (thursdaySlots.length > 0) {
    console.log(`\n❌❌❌ ERROR: Found ${thursdaySlots.length} THURSDAY slots! This is WRONG!`);
    process.exit(1);
  } else {
    console.log(`\n✅ No Thursday slots found`);
  }
}).catch(console.error);

