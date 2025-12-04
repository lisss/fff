import { suggestTimes } from './src/index.ts';
import { calendarEvents } from './src/calendarEvents.ts';

const testEmail = {
  threadId: 'test',
  isFirstInThread: true,
  providerEmailId: 'test',
  to: [{ address: 'matt.ffrench@fyxer.com', name: 'Matt Ffrench' }],
  from: { address: 'serafin@fyxer.com', name: 'Serafin' },
  cc: [],
  bcc: [],
  content: '',
  fullBody: 'Are you free for 30 minutes on Wednesday afternoon or Fri 9am–1pm for a planning session?',
  isDraft: false,
  isSpam: false,
  messageId: '<test>',
  forwardedContent: undefined,
  hasDoctypeHtml: false,
  subject: 'Meeting Proposal',
  sentAt: new Date(),
  attachmentData: [],
  hasUnsubscribeLink: false,
  headers: [],
  folderIds: [],
  categoryIds: [],
  isRead: false,
  toEmailAddresses: ['matt.ffrench@fyxer.com'],
  ccEmailAddresses: [],
};

suggestTimes({
  meetingProposalEmailMessage: testEmail,
  calendarEvents,
  userEmail: 'matt.ffrench@fyxer.com',
}).then((slots) => {
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  console.log('\n=== RETURNED SLOTS ===');
  slots.forEach((slot, i) => {
    const slotInPST = new Date(slot.startsAt.toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }));
    const dayName = dayNames[slotInPST.getDay()];
    const timeInPST = slot.startsAt.toLocaleString('en-US', { 
      timeZone: 'America/Los_Angeles', 
      hour: 'numeric', 
      minute: '2-digit', 
      hour12: true 
    });
    console.log(`Slot ${i + 1}: ${dayName} at ${timeInPST} PST`);
  });
  
  const days = slots.map(slot => {
    const slotInPST = new Date(slot.startsAt.toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }));
    return dayNames[slotInPST.getDay()];
  });
  const uniqueDays = [...new Set(days)];
  console.log('\nDays returned:', uniqueDays.join(', '));
  
  if (days.includes('Thursday')) {
    console.log('\n❌❌❌ ERROR: Thursday slots found! This is WRONG!');
    process.exit(1);
  }
  if (!uniqueDays.includes('Wednesday') || !uniqueDays.includes('Friday')) {
    console.log('\n⚠️ Missing Wednesday or Friday slots');
  } else {
    console.log('\n✅ Correct: Only Wednesday and Friday slots');
  }
}).catch(console.error);

