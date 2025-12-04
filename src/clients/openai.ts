import "dotenv/config";
import OpenAI from "openai";

const apiKey = process.env.OPENAI_API_KEY;

// Only create OpenAI client if API key is available
// This allows the code to run in fallback mode when API key is not set
export const openai = apiKey
  ? new OpenAI({
      apiKey,
    })
  : (null as unknown as OpenAI);
