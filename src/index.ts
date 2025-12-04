import "dotenv/config";
import { EmailMessage } from "./types/EmailMessage";
import { TimeInterval } from "./types/TimeInterval";
import { CalendarEvent } from "./types/CalendarEvent";
import { calendarEvents } from "./calendarEvents";
import { openai } from "./clients/openai";
import {
  addDays,
  addHours,
  addMinutes,
  startOfDay,
  endOfDay,
  isBefore,
  isAfter,
  isSameDay,
  setHours,
  setMinutes,
} from "date-fns";
import { fromZonedTime, toZonedTime, formatInTimeZone } from "date-fns-tz";

const USER_EMAIL = "matt.ffrench@fyxer.com";

type DaySpecificTimeRange = {
  day: string;
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
};

type DaySpecificTime = {
  day: string;
  hour: number;
  minute: number;
  timezone?: string;
};

type MeetingRequirements = {
  durationMinutes: number | null;
  preferredDays: string[] | null;
  preferredTimeOfDay: "morning" | "afternoon" | "evening" | null;
  preferredSpecificTimes: string[] | null;
  daySpecificTimeRanges: DaySpecificTimeRange[] | null;
  daySpecificTimes: DaySpecificTime[] | null;
  timezone: string | null;
  urgency: "asap" | "soon" | "flexible" | null;
  dateRange: {
    start: string | null;
    end: string | null;
  } | null;
};

type UserPreferences = {
  timezone: string;
  workingHours: {
    start: { hour: number; minute: number };
    end: { hour: number; minute: number };
  };
  workingDays: number[]; // 0 = Sunday, 1 = Monday, etc.
  minAdvanceNoticeHours: number;
  maxSuggestions: number;
};

const DEFAULT_USER_PREFERENCES: UserPreferences = {
  timezone: "America/Los_Angeles",
  workingHours: {
    start: { hour: 9, minute: 0 },
    end: { hour: 17, minute: 0 },
  },
  workingDays: [1, 2, 3, 4, 5], // Monday to Friday
  minAdvanceNoticeHours: 2,
  maxSuggestions: 3,
};

const extractMeetingRequirementsFallback = (
  email: EmailMessage
): MeetingRequirements => {
  const emailBody = (email.fullBody || email.content || "").toLowerCase();
  const emailSubject = (email.subject || "").toLowerCase();
  const fullText = `${emailSubject} ${emailBody}`;

  let durationMinutes: number | null = null;
  const durationMatch = fullText.match(/(\d+)\s*(?:minute|min|hour|hr)/i);
  if (durationMatch) {
    const value = parseInt(durationMatch[1], 10);
    if (fullText.includes("hour") || fullText.includes("hr")) {
      durationMinutes = value * 60;
    } else {
      durationMinutes = value;
    }
  }

  let preferredTimeOfDay: "morning" | "afternoon" | "evening" | null = null;
  if (fullText.includes("morning")) {
    preferredTimeOfDay = "morning";
  } else if (fullText.includes("afternoon")) {
    preferredTimeOfDay = "afternoon";
  } else if (fullText.includes("evening")) {
    preferredTimeOfDay = "evening";
  }

  let timezone: string | null = null;
  if (fullText.match(/\b(pst|pdt|pacific)\b/i)) {
    timezone = "America/Los_Angeles";
  } else if (fullText.match(/\b(est|edt|eastern)\b/i)) {
    timezone = "America/New_York";
  } else if (fullText.match(/\b(cst|cdt|central)\b/i)) {
    timezone = "America/Chicago";
  }

  let urgency: "asap" | "soon" | "flexible" | null = null;
  if (fullText.match(/\b(asap|urgent|immediately|right away)\b/i)) {
    urgency = "asap";
  } else if (fullText.match(/\b(soon|quickly|this week)\b/i)) {
    urgency = "soon";
  } else {
    urgency = "flexible";
  }

  const preferredDays: string[] = [];
  const daySpecificTimeRanges: DaySpecificTimeRange[] = [];
  const daySpecificTimes: DaySpecificTime[] = [];
  const dayPatterns = [
    { pattern: /\b(sunday|sun)\b/gi, name: "sunday" },
    { pattern: /\b(monday|mon)\b/gi, name: "monday" },
    { pattern: /\b(tuesday|tue|tues)\b/gi, name: "tuesday" },
    { pattern: /\b(wednesday|wed)\b/gi, name: "wednesday" },
    { pattern: /\b(thursday|thu|thurs)\b/gi, name: "thursday" },
    { pattern: /\b(friday|fri)\b/gi, name: "friday" },
    { pattern: /\b(saturday|sat)\b/gi, name: "saturday" },
  ];

  for (const { pattern, name } of dayPatterns) {
    if (pattern.test(fullText)) {
      preferredDays.push(name);
      
      const dayAbbrev = name.substring(0, 3);
      
      const dayTimeRangeRegex = new RegExp(`\\b(${name}|${dayAbbrev})\\s+([0-9]{1,2})\\s*(am|pm)\\s*[–-]\\s*([0-9]{1,2})\\s*(am|pm)`, "i");
      const timeRangeMatch = fullText.match(dayTimeRangeRegex);
      if (timeRangeMatch) {
        let startHour = parseInt(timeRangeMatch[2], 10);
        const startAmPm = timeRangeMatch[3] || "";
        let endHour = parseInt(timeRangeMatch[4], 10);
        const endAmPm = timeRangeMatch[5] || "";
        
        if (startAmPm.toLowerCase() === "pm" && startHour !== 12) {
          startHour += 12;
        } else if (startAmPm.toLowerCase() === "am" && startHour === 12) {
          startHour = 0;
        }
        
        if (endAmPm.toLowerCase() === "pm" && endHour !== 12) {
          endHour += 12;
        } else if (endAmPm.toLowerCase() === "am" && endHour === 12) {
          endHour = 0;
        }
        
        daySpecificTimeRanges.push({
          day: name,
          startHour,
          startMinute: 0,
          endHour,
          endMinute: 0,
        });
      } else {
        const dayTimeRegex = new RegExp(`\\b(${name}|${dayAbbrev})\\s+([0-9]{1,2})\\s*(am|pm)`, "i");
        const timeMatch = fullText.match(dayTimeRegex);
        if (timeMatch) {
          let hour = parseInt(timeMatch[2], 10);
          const amPm = timeMatch[3] || "";
          
          if (amPm.toLowerCase() === "pm" && hour !== 12) {
            hour += 12;
          } else if (amPm.toLowerCase() === "am" && hour === 12) {
            hour = 0;
          }
          
          daySpecificTimes.push({
            day: name,
            hour,
            minute: 0,
            timezone: timezone || undefined,
          });
        }
      }
    }
  }

  return {
    durationMinutes,
    preferredDays: preferredDays.length > 0 ? preferredDays : null,
    preferredTimeOfDay,
    preferredSpecificTimes: null,
    daySpecificTimeRanges: daySpecificTimeRanges.length > 0 ? daySpecificTimeRanges : null,
    daySpecificTimes: daySpecificTimes.length > 0 ? daySpecificTimes : null,
    timezone,
    urgency,
    dateRange: null,
  };
};

const extractMeetingRequirements = async (
  email: EmailMessage
): Promise<MeetingRequirements> => {
  const emailBody = email.fullBody || email.content || "";
  const emailSubject = email.subject || "";

  if (!process.env.OPENAI_API_KEY) {
    console.warn(
      "OPENAI_API_KEY not set, using fallback extraction method. For better results, set OPENAI_API_KEY in your .env file."
    );
    return extractMeetingRequirementsFallback(email);
  }

  const prompt = `You are analyzing a meeting proposal email. Extract structured information about the meeting request.

Email subject: ${emailSubject}
Email body: ${emailBody}

Extract the following information:
1. Duration in minutes (e.g., "30 minutes" = 30, "1 hour" = 60, "45 mins" = 45). If not specified, return null.
2. Preferred days mentioned: Extract actual day names like "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday" or their abbreviations like "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun". Return as an array of lowercase day names (e.g., ["wednesday", "friday"]). Do NOT include relative terms like "today", "tomorrow", "next week" - only actual day names. Return null if no specific days are mentioned.
3. Preferred time of day: "morning", "afternoon", or "evening". Return null if not specified.
4. Specific times mentioned (e.g., ["4pm", "9am PST", "10am PST Thursday"]). Return null if not specified.
5. Day-specific time ranges: If a day has a specific time range mentioned (e.g., "Fri 9am–1pm" or "Friday 9am-1pm"), extract it. Return as an array of objects with structure: [{"day": "friday", "startHour": 9, "startMinute": 0, "endHour": 13, "endMinute": 0}]. Times should be in 24-hour format. Return null if not specified.
6. Day-specific times: If a day has a specific time mentioned (e.g., "Monday 4pm", "Wednesday 9am PST", "Thursday 10am PST", "either 9am PST Wednesday or 10am PST Thursday"), extract it. Return as an array of objects with structure: [{"day": "monday", "hour": 16, "minute": 0, "timezone": "America/Los_Angeles"}]. Times should be in 24-hour format. If timezone is mentioned in the email, use it; otherwise return null for timezone. Return null if not specified.
7. Timezone mentioned (e.g., "PST", "Pacific time", "EST"). Return null if not specified.
8. Urgency: "asap" if urgent/immediate, "soon" if within a few days, "flexible" if no urgency indicated. Return null if unclear.
9. Date range: start and end dates if a range is mentioned (e.g., "next week", "Wednesday-Friday"). Return null if not specified.

Return a JSON object with this structure:
{
  "durationMinutes": number | null,
  "preferredDays": string[] | null,
  "preferredTimeOfDay": "morning" | "afternoon" | "evening" | null,
  "preferredSpecificTimes": string[] | null,
  "daySpecificTimeRanges": [{"day": string, "startHour": number, "startMinute": number, "endHour": number, "endMinute": number}] | null,
  "daySpecificTimes": [{"day": string, "hour": number, "minute": number, "timezone": string | null}] | null,
  "timezone": string | null,
  "urgency": "asap" | "soon" | "flexible" | null,
  "dateRange": {
    "start": string | null,
    "end": string | null
  } | null
}

Only return valid JSON, no additional text.`;

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content:
            "You are a helpful assistant that extracts structured data from meeting proposal emails. Always return valid JSON only.",
        },
        {
          role: "user",
          content: prompt,
        },
      ],
      temperature: 0.1,
      response_format: { type: "json_object" },
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error("No response from OpenAI");
    }

    const parsed = JSON.parse(content) as MeetingRequirements;
    return parsed;
  } catch (error) {
    console.error("Error extracting meeting requirements with OpenAI, using fallback:", error);
    return extractMeetingRequirementsFallback(email);
  }
};

const isTimeSlotAvailable = (
  start: Date,
  end: Date,
  calendarEvents: CalendarEvent[],
  userEmail: string
): boolean => {
  for (const event of calendarEvents) {
    const userInvitee = event.invitees.find(
      (inv) => inv.emailAddress === userEmail
    );
    if (userInvitee?.attendanceDecision === "DECLINED") {
      continue;
    }

    const eventStart = event.startsAt;
    const eventEnd = event.endsAt;

    if (event.isAllDay) {
      if (
        isSameDay(start, eventStart) ||
        (isAfter(start, eventStart) && isBefore(start, eventEnd)) ||
        (isBefore(start, eventStart) && isAfter(end, eventStart))
      ) {
        return false;
      }
      continue;
    }

    const hasOverlap =
      (start.getTime() < eventEnd.getTime() && end.getTime() > eventStart.getTime()) ||
      (eventStart.getTime() < end.getTime() && eventEnd.getTime() > start.getTime());

    if (hasOverlap) {
      return false;
    }
  }
  return true;
};

const getAvailableTimeSlots = (
  calendarEvents: CalendarEvent[],
  requirements: MeetingRequirements,
  preferences: UserPreferences,
  userEmail: string
): TimeInterval[] => {
  const durationMinutes = requirements.durationMinutes || 30;
  const slots: TimeInterval[] = [];
  const now = new Date();

  const emailTimezone = requirements.timezone || preferences.timezone;
  const userTimezone = preferences.timezone;

  let searchStartDate = now;
  if (preferences.minAdvanceNoticeHours > 0) {
    searchStartDate = addHours(now, preferences.minAdvanceNoticeHours);
  }

  if (requirements.dateRange?.start) {
    const rangeStart = new Date(requirements.dateRange.start);
    if (rangeStart > searchStartDate) {
      searchStartDate = rangeStart;
    }
  }

  let searchEndDate: Date;
  if (requirements.dateRange?.end) {
    searchEndDate = new Date(requirements.dateRange.end);
  } else if (requirements.urgency === "asap") {
    searchEndDate = addDays(searchStartDate, 2);
  } else if (requirements.urgency === "soon") {
    searchEndDate = addDays(searchStartDate, 3);
  } else {
    searchEndDate = addDays(searchStartDate, 14);
  }

  const getDayNameInTimezone = (date: Date, timezone: string): string => {
    const dayNames = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
    const dayOfWeekStr = formatInTimeZone(date, timezone, "EEEE");
    return dayOfWeekStr.toLowerCase();
  };

  const dayNameMatches = (date: Date, preferredDays: string[] | null, timezone: string): boolean => {
    if (!preferredDays || preferredDays.length === 0) return true;
    const dayName = getDayNameInTimezone(date, timezone);
    const normalizedDayName = dayName.toLowerCase();
    return preferredDays.some((pref) => {
      const normalizedPref = pref.toLowerCase();
      return (
        normalizedDayName === normalizedPref ||
        normalizedDayName.startsWith(normalizedPref) ||
        normalizedPref.startsWith(normalizedDayName) ||
        (normalizedPref === "wed" && normalizedDayName === "wednesday") ||
        (normalizedPref === "fri" && normalizedDayName === "friday") ||
        (normalizedPref === "mon" && normalizedDayName === "monday") ||
        (normalizedPref === "tue" && normalizedDayName === "tuesday") ||
        (normalizedPref === "thu" && normalizedDayName === "thursday") ||
        (normalizedPref === "sat" && normalizedDayName === "saturday") ||
        (normalizedPref === "sun" && normalizedDayName === "sunday")
      );
    });
  };

  const specificTimeSlots: TimeInterval[] = [];
  if (requirements.preferredSpecificTimes && requirements.preferredSpecificTimes.length > 0) {
  }

  const searchStartInEmailTz = toZonedTime(searchStartDate, emailTimezone);
  const searchEndInEmailTz = toZonedTime(searchEndDate, emailTimezone);
  
  let currentDateInEmailTz = startOfDay(searchStartInEmailTz);
  const endDateInEmailTz = endOfDay(searchEndInEmailTz);

  while (currentDateInEmailTz <= endDateInEmailTz) {
    const currentDateUTC = fromZonedTime(currentDateInEmailTz, emailTimezone);
    const currentDayName = getDayNameInTimezone(currentDateUTC, emailTimezone);
    
    if (
      requirements.preferredDays &&
      requirements.preferredDays.length > 0
    ) {
      const matches = dayNameMatches(currentDateUTC, requirements.preferredDays, emailTimezone);
      
      if (!matches) {
        currentDateInEmailTz = addDays(currentDateInEmailTz, 1);
        continue;
      }
      
      if (currentDayName === "thursday" && !requirements.preferredDays.includes("thursday")) {
        currentDateInEmailTz = addDays(currentDateInEmailTz, 1);
        continue;
      }
    }
    
    const dayOfWeekInUserTz = toZonedTime(currentDateUTC, userTimezone).getDay();
    if (!preferences.workingDays.includes(dayOfWeekInUserTz)) {
      currentDateInEmailTz = addDays(currentDateInEmailTz, 1);
      continue;
    }

    const zonedStartOfDay = startOfDay(currentDateInEmailTz);

    let dayStart: Date;
    let dayEnd: Date;
    
    const daySpecificTime = requirements.daySpecificTimes?.find(
      (dt) => dt.day === currentDayName
    );
    
    const daySpecificRange = requirements.daySpecificTimeRanges?.find(
      (range) => range.day === currentDayName
    );

    if (daySpecificTime) {
      const specificTime = fromZonedTime(
        setMinutes(
          setHours(zonedStartOfDay, daySpecificTime.hour),
          daySpecificTime.minute
        ),
        emailTimezone
      );
      dayStart = specificTime;
      dayEnd = addMinutes(specificTime, durationMinutes);
    } else if (daySpecificRange) {
      dayStart = fromZonedTime(
        setMinutes(
          setHours(zonedStartOfDay, daySpecificRange.startHour),
          daySpecificRange.startMinute
        ),
        emailTimezone
      );
      dayEnd = fromZonedTime(
        setMinutes(
          setHours(zonedStartOfDay, daySpecificRange.endHour),
          daySpecificRange.endMinute
        ),
        emailTimezone
      );
    } else if (requirements.preferredTimeOfDay === "morning") {
      dayStart = fromZonedTime(
        setMinutes(
          setHours(zonedStartOfDay, preferences.workingHours.start.hour),
          preferences.workingHours.start.minute
        ),
        emailTimezone
      );
      dayEnd = fromZonedTime(
        setMinutes(setHours(zonedStartOfDay, 12), 0),
        emailTimezone
      );
    } else if (requirements.preferredTimeOfDay === "afternoon") {
      dayStart = fromZonedTime(
        setMinutes(setHours(zonedStartOfDay, 12), 0),
        emailTimezone
      );
      dayEnd = fromZonedTime(
        setMinutes(
          setHours(zonedStartOfDay, preferences.workingHours.end.hour),
          preferences.workingHours.end.minute
        ),
        emailTimezone
      );
    } else if (requirements.preferredTimeOfDay === "evening") {
      dayStart = fromZonedTime(
        setMinutes(
          setHours(zonedStartOfDay, preferences.workingHours.end.hour),
          preferences.workingHours.end.minute
        ),
        emailTimezone
      );
      dayEnd = fromZonedTime(
        setMinutes(setHours(zonedStartOfDay, 20), 0),
        emailTimezone
      );
    } else {
      dayStart = fromZonedTime(
        setMinutes(
          setHours(zonedStartOfDay, preferences.workingHours.start.hour),
          preferences.workingHours.start.minute
        ),
        emailTimezone
      );
      dayEnd = fromZonedTime(
        setMinutes(
          setHours(zonedStartOfDay, preferences.workingHours.end.hour),
          preferences.workingHours.end.minute
        ),
        emailTimezone
      );
    }

    if (daySpecificTime) {
      if (!isBefore(dayStart, now) && isTimeSlotAvailable(dayStart, dayEnd, calendarEvents, userEmail)) {
        slots.push({
          startsAt: dayStart,
          endsAt: dayEnd,
        });
      }
    } else {
      let slotStart = dayStart;
      while (slotStart < dayEnd) {
        const slotEnd = addMinutes(slotStart, durationMinutes);

        if (slotEnd > dayEnd) {
          break;
        }

        if (isBefore(slotStart, now)) {
          slotStart = addMinutes(slotStart, 30);
          continue;
        }

        if (isTimeSlotAvailable(slotStart, slotEnd, calendarEvents, userEmail)) {
          if (
            requirements.preferredDays &&
            requirements.preferredDays.length > 0
          ) {
            const slotDayName = getDayNameInTimezone(slotStart, emailTimezone);
            
            if (!dayNameMatches(slotStart, requirements.preferredDays, emailTimezone)) {
              slotStart = addMinutes(slotStart, 30);
              continue;
            }
          }
          
          slots.push({
            startsAt: slotStart,
            endsAt: slotEnd,
          });
        }

        slotStart = addMinutes(slotStart, 30);
      }
    }

    currentDateInEmailTz = addDays(currentDateInEmailTz, 1);
  }

  if (specificTimeSlots.length > 0) {
    const availableSpecificSlots = specificTimeSlots.filter((slot) => {
      if (!isTimeSlotAvailable(slot.startsAt, slot.endsAt, calendarEvents, userEmail)) {
        return false;
      }
      if (requirements.preferredDays && requirements.preferredDays.length > 0) {
        return dayNameMatches(slot.startsAt, requirements.preferredDays, emailTimezone);
      }
      return true;
    });
    if (availableSpecificSlots.length > 0) {
      const combined = [...availableSpecificSlots, ...slots];
      combined.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
      const filteredCombined = combined.filter((slot) => {
        if (requirements.preferredDays && requirements.preferredDays.length > 0) {
          return dayNameMatches(slot.startsAt, requirements.preferredDays, emailTimezone);
        }
        return true;
      });
      return filteredCombined.slice(0, preferences.maxSuggestions);
    }
  }

  let finalSlots = slots;
  if (requirements.preferredDays && requirements.preferredDays.length > 0) {
    const dayNames = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
    const filteredSlots: TimeInterval[] = [];
    
    for (const slot of slots) {
      const slotDayName = getDayNameInTimezone(slot.startsAt, emailTimezone);
      const matches = dayNameMatches(slot.startsAt, requirements.preferredDays, emailTimezone);
      
      if (!matches || (slotDayName === "thursday" && !requirements.preferredDays.includes("thursday"))) {
        continue;
      }
      
      filteredSlots.push(slot);
    }
    
    finalSlots = filteredSlots;
  }

  finalSlots.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());

  if (requirements.preferredDays && requirements.preferredDays.length > 0) {
    const finalFiltered: TimeInterval[] = [];
    for (const slot of finalSlots) {
      const slotDayName = getDayNameInTimezone(slot.startsAt, emailTimezone);
      
      if (slotDayName === "thursday" && !requirements.preferredDays.includes("thursday")) {
        continue;
      }
      
      if (!requirements.preferredDays.includes(slotDayName)) {
        continue;
      }
      
      finalFiltered.push(slot);
    }
    
    if (requirements.preferredDays.length > 1) {
      const slotsByDay: Record<string, TimeInterval[]> = {};
      for (const day of requirements.preferredDays) {
        slotsByDay[day] = [];
      }
      
      for (const slot of finalFiltered) {
        const slotDayName = getDayNameInTimezone(slot.startsAt, emailTimezone);
        if (slotsByDay[slotDayName]) {
          slotsByDay[slotDayName].push(slot);
        }
      }
      
      const balancedSlots: TimeInterval[] = [];
      const maxPerDay = Math.max(1, Math.floor(preferences.maxSuggestions / requirements.preferredDays.length));
      
      for (const day of requirements.preferredDays) {
        const daySlots = slotsByDay[day].slice(0, maxPerDay);
        balancedSlots.push(...daySlots);
      }
      
      balancedSlots.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
      return balancedSlots.slice(0, preferences.maxSuggestions);
    }
    
    return finalFiltered.slice(0, preferences.maxSuggestions);
  }

  return finalSlots.slice(0, preferences.maxSuggestions);
};

export const suggestTimes = async ({
  meetingProposalEmailMessage,
  calendarEvents,
  userEmail,
  userPreferences,
}: {
  meetingProposalEmailMessage: EmailMessage;
  calendarEvents: CalendarEvent[];
  userEmail: string;
  userPreferences?: Partial<UserPreferences>;
}): Promise<TimeInterval[]> => {
  const preferences: UserPreferences = {
    ...DEFAULT_USER_PREFERENCES,
    ...userPreferences,
  };

  const requirements = await extractMeetingRequirements(
    meetingProposalEmailMessage
  );

  const slots = getAvailableTimeSlots(
    calendarEvents,
    requirements,
    preferences,
    userEmail
  );

  return slots;
};
