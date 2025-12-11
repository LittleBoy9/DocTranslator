import { GoogleGenAI, Type, Schema, Chat } from "@google/genai";
import { blobToBase64 } from "./utils";
import { MedicalReport, PatientProfile } from "../types";

const reportSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    summary: {
      type: Type.STRING,
      description: "A simple, easy-to-understand summary of the doctor's visit, avoiding medical jargon.",
    },
    medicationSchedule: {
      type: Type.ARRAY,
      description: "List of medications prescribed or discussed.",
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING, description: "Name of the medicine" },
          dosage: { type: Type.STRING, description: "How much to take" },
          frequency: { type: Type.STRING, description: "When to take it (e.g., 'Morning and Night', 'With food')" },
          notes: { type: Type.STRING, description: "Any special instructions (e.g., 'Don't drive after taking')" },
        },
        required: ["name", "dosage", "frequency", "notes"],
      },
    },
    dos: {
      type: Type.ARRAY,
      description: "List of things the patient SHOULD do.",
      items: { type: Type.STRING },
    },
    donts: {
      type: Type.ARRAY,
      description: "List of things the patient should AVOID.",
      items: { type: Type.STRING },
    },
    warningSigns: {
      type: Type.ARRAY,
      description: "Symptoms that indicate the patient needs to call the doctor or go to the hospital immediately.",
      items: { type: Type.STRING },
    },
    followUpQuestions: {
      type: Type.ARRAY,
      description: "Smart questions the patient should ask at their next visit or call.",
      items: { type: Type.STRING },
    },
    glossary: {
      type: Type.ARRAY,
      description: "List of complex medical terms mentioned, with simple 1-sentence definitions.",
      items: {
        type: Type.OBJECT,
        properties: {
            term: { type: Type.STRING },
            definition: { type: Type.STRING, description: "Simple definition for a layperson" }
        },
        required: ["term", "definition"]
      }
    }
  },
  required: ["summary", "medicationSchedule", "dos", "donts", "warningSigns", "followUpQuestions", "glossary"],
};

export const analyzeMedicalAudio = async (
  audioBlob: Blob | null,
  imageBlob: Blob | null,
  targetLanguage: string,
  profile: PatientProfile | null
): Promise<MedicalReport> => {
  try {
    const apiKey = process.env.API_KEY;
    if (!apiKey) {
      throw new Error("API Key is missing. Please set process.env.API_KEY.");
    }
    
    if (!audioBlob && !imageBlob) {
        throw new Error("Either audio or image must be provided.");
    }

    const ai = new GoogleGenAI({ apiKey });
    
    // Determine Input Type
    let inputType: 'audio' | 'image' | 'both' = 'audio';
    if (audioBlob && imageBlob) inputType = 'both';
    else if (imageBlob) inputType = 'image';

    // Build context string from profile
    let profileContext = "";
    if (profile) {
      profileContext = `
        PATIENT CONTEXT:
        Name: ${profile.name}
        Age: ${profile.age}
        Known Conditions: ${profile.conditions}
        Known Allergies: ${profile.allergies}
        
        IMPORTANT: If the doctor prescribes something the patient is allergic to, or suggests something conflicting with their conditions, please highlight this in the 'summary' or 'notes'.
      `;
    }

    const prompt = `
      You are an empathetic and clear medical translator. 
      ${audioBlob ? "Analyze this audio recording of a doctor's visit" : "Analyze this image of a medical prescription, lab report, or discharge summary."}
      ${audioBlob && imageBlob ? " AND the attached image (which might be a prescription or lab report)" : ""}
      The patient may be elderly, non-native speaker, or anxious, so they need very simple, plain language.
      ${profileContext}
      
      Tasks:
      1. Summarize the diagnosis and key points simply.
      2. Extract a clear medication schedule. ${imageBlob ? "Use the image to verify spelling and dosage." : ""}
      3. List specific Do's and Don'ts.
      4. Identify urgent warning signs.
      5. Suggest follow-up questions.
      6. Identify complex terms and provide a glossary.

      CRITICAL: Translate the ENTIRE output into this language: ${targetLanguage}.
    `;

    const parts: any[] = [{ text: prompt }];

    // Attach Audio if present
    if (audioBlob) {
        const base64Audio = await blobToBase64(audioBlob);
        parts.unshift({
            inlineData: {
                mimeType: audioBlob.type,
                data: base64Audio,
            },
        });
    }

    // Attach Image if present
    if (imageBlob) {
        const base64Image = await blobToBase64(imageBlob);
        // Insert image correctly based on existing parts
        const insertionIndex = audioBlob ? 1 : 0;
        parts.splice(insertionIndex, 0, {
            inlineData: {
                mimeType: imageBlob.type,
                data: base64Image
            }
        });
    }

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: {
        parts: parts,
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: reportSchema,
        temperature: 0.2, 
      },
    });

    if (!response.text) {
      throw new Error("No response received from Gemini.");
    }

    const data = JSON.parse(response.text);
    
    // Enrich with local metadata
    const report: MedicalReport = {
      ...data,
      id: crypto.randomUUID(),
      date: new Date().toISOString(),
      language: targetLanguage,
      inputType: inputType
    };

    return report;
  } catch (error) {
    console.error("Error analyzing input:", error);
    throw error;
  }
};

export const translateExistingReport = async (
    report: MedicalReport,
    targetLanguage: string
): Promise<MedicalReport> => {
    try {
        const apiKey = process.env.API_KEY;
        if (!apiKey) throw new Error("API Key is missing");

        const ai = new GoogleGenAI({ apiKey });

        const prompt = `
            You are a professional medical translator. 
            Translate the values of the provided JSON medical report into ${targetLanguage}.
            
            Rules:
            1. Keep the exact same JSON structure and keys.
            2. Only translate the text values (summary, medication notes, dos, donts, etc).
            3. Do not change numbers or dosage amounts (e.g. 500mg).
            4. Ensure the tone remains simple and empathetic.

            Input JSON:
            ${JSON.stringify(report)}
        `;

        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: reportSchema,
            }
        });

        if (!response.text) {
            throw new Error("Translation failed");
        }

        const translatedData = JSON.parse(response.text);

        return {
            ...translatedData,
            id: report.id, // Keep original ID
            date: report.date, // Keep original date
            inputType: report.inputType, // Keep original source type
            language: targetLanguage
        };

    } catch (error) {
        console.error("Error translating report:", error);
        throw error;
    }
}

export const createChatSession = (report: MedicalReport): Chat => {
    const apiKey = process.env.API_KEY;
    if (!apiKey) throw new Error("API Key missing");
    
    const ai = new GoogleGenAI({ apiKey });
    
    const context = `
      You are a helpful medical assistant. You are answering questions for a patient based ONLY on the following report from their doctor's visit.
      
      Report Summary: ${report.summary}
      Medications: ${JSON.stringify(report.medicationSchedule)}
      Do's: ${report.dos.join(', ')}
      Don'ts: ${report.donts.join(', ')}
      Warnings: ${report.warningSigns.join(', ')}

      Language: ${report.language}

      Rules:
      1. Answer simply and clearly.
      2. If the answer is not in the report, say "The doctor didn't mention that in this recording. Please check with them directly."
      3. Do not give outside medical advice.
    `;

    return ai.chats.create({
        model: 'gemini-2.5-flash',
        config: {
            systemInstruction: context,
        }
    });
}