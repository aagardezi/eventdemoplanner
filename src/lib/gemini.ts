import { GoogleGenAI } from '@google/genai';

const project = process.env.GOOGLE_CLOUD_PROJECT || process.env.GCP_PROJECT || process.env.GCLOUD_PROJECT;
const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;

const ai = new GoogleGenAI(
  apiKey
    ? { apiKey }
    : project
    ? { enterprise: true, project, location: 'global' }
    : {}
);

const MODEL_NAME = 'gemini-2.5-flash';

export interface GroupedCategory {
  name: string;
  description: string;
  ideaIds: string[];
}

export const groupIdeas = async (
  ideas: { id: string; text: string }[]
): Promise<GroupedCategory[]> => {
  const prompt = `You are an expert event planner and facilitator.
Your task is to analyze a list of raw ideas submitted by participants for a demo hackathon/event and group them into logical, distinct categories.

Here is the list of ideas:
${JSON.stringify(ideas, null, 2)}

Instructions:
1. Group these ideas into logical themes/categories.
2. Provide a short, catchy name for each category.
3. Provide a brief description of the theme of the category.
4. List the IDs of the ideas that belong to each category.
5. Ensure every idea is assigned to a category. If an idea doesn't fit anywhere, you can create a "Miscellaneous" or "Other" category.
6. The output must be a JSON object containing a "categories" array.
`;

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'object',
        properties: {
          categories: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                description: { type: 'string' },
                ideaIds: { type: 'array', items: { type: 'string' } },
              },
              required: ['name', 'description', 'ideaIds'],
            },
          },
        },
        required: ['categories'],
      },
    },
  });

  if (!response.text) {
    throw new Error('Gemini returned empty response');
  }

  const result = JSON.parse(response.text);
  return result.categories;
};

export interface ConsolidatedProposal {
  title: string;
  description: string;
  antigravityPrompt: string;
}

export const consolidateCategory = async (
  categoryName: string,
  categoryDescription: string,
  ideas: string[]
): Promise<ConsolidatedProposal> => {
  const prompt = `You are an expert AI developer and product manager.
Your task is to take a category of demo ideas and consolidate them into a single, cohesive, and exciting "Unified Demo Proposal".
You will also generate a detailed prompt for an AI Coder (called "Antigravity") to build this demo.

Category: ${categoryName}
Description: ${categoryDescription}

Ideas in this category:
${ideas.map((idea, i) => `${i + 1}. "${idea}"`).join('\n')}

Instructions:
1. Create a catchy, professional "Unified Demo Title" that represents the consolidated ideas.
2. Write a clear "Description" explaining what the demo does and how it addresses the ideas in this category.
3. Generate a detailed "Antigravity Prompt". This prompt will be fed to an AI coder (like Claude or Gemini) to build the UI.
   The prompt MUST instruct the AI coder to:
   - Build a fully functional, interactive frontend UI using modern React/Next.js/Tailwind CSS.
   - Generate realistic mock data to populate the UI.
   - Handle user interactions (clicks, forms, filters, etc.) with state management (no backend needed, all interactive in frontend).
   - Make it look slick, professional, and visually appealing.
   - Include specific features requested in the participant ideas if they make sense in the unified demo.
4. The output must be a JSON object with "title", "description", and "antigravityPrompt" fields.
`;

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          antigravityPrompt: { type: 'string' },
        },
        required: ['title', 'description', 'antigravityPrompt'],
      },
    },
  });

  if (!response.text) {
    throw new Error('Gemini returned empty response');
  }

  return JSON.parse(response.text) as ConsolidatedProposal;
};
