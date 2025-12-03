import OpenAI from "openai";
import { execSync } from "child_process";
import fs from "fs";
import path from "path";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// Categories to verify against
const CATEGORY_KEYWORDS: { [key: string]: string[] } = {
  programming: ["code", "coding", "programming", "developer", "software", "terminal", "IDE", "computer", "script"],
  music: ["music", "musician", "instrument", "singing", "song", "concert", "audio", "band", "performance"],
  science: ["science", "experiment", "lab", "research", "molecule", "physics", "chemistry", "biology"],
  english: ["writing", "language", "english", "book", "reading", "literature", "text", "speech"],
  art: ["art", "painting", "drawing", "artist", "creative", "design", "sculpture"],
  sports: ["sport", "game", "athletic", "competition", "team", "player", "exercise", "training"],
  education: ["education", "learning", "school", "class", "lesson", "teach", "student", "university"],
  gaming: ["game", "gaming", "video game", "player", "esports", "multiplayer", "gameplay"],
  technology: ["technology", "tech", "gadget", "device", "innovation", "digital", "electronic"],
};

async function extractFrameFromVideo(videoPath: string): Promise<Buffer> {
  try {
    const framePath = path.join(path.dirname(videoPath), "frame.png");
    
    // Extract the first frame from the video using ffmpeg
    const cmd = `ffmpeg -i "${videoPath}" -ss 00:00:01 -vframes 1 -q:v 2 "${framePath}" -y 2>&1`;
    
    try {
      execSync(cmd, { encoding: "utf-8", stdio: "pipe" });
    } catch (e) {
      console.error("FFmpeg error:", e);
      // If ffmpeg fails, return a dummy buffer to proceed (will fail moderation gracefully)
      throw new Error("FFmpeg frame extraction failed");
    }
    
    // Check if frame file was created
    if (!fs.existsSync(framePath)) {
      throw new Error("Frame file was not created");
    }
    
    const frameBuffer = fs.readFileSync(framePath);
    
    // Clean up temp file
    try {
      fs.unlinkSync(framePath);
    } catch (e) {
      console.warn("Could not delete temp frame file:", e);
    }
    
    return frameBuffer;
  } catch (error) {
    console.error("Error extracting frame:", error);
    throw new Error("Failed to extract video frame for analysis");
  }
}

export async function moderateVideoContent(
  videoPath: string,
  categoryId: string | null,
  title: string,
  description: string
): Promise<{ approved: boolean; reason?: string }> {
  try {
    console.log(`[Moderation] Checking video: ${title} for category: ${categoryId}`);
    
    // If no category selected, approve by default
    if (!categoryId) {
      console.log("[Moderation] No category selected, approving");
      return { approved: true };
    }

    // Extract a frame from the video
    console.log("[Moderation] Extracting frame from video...");
    const frameBuffer = await extractFrameFromVideo(videoPath);
    const base64Frame = frameBuffer.toString("base64");
    console.log(`[Moderation] Frame extracted successfully (${frameBuffer.length} bytes)`);

    // Get category keywords for verification
    const categoryKeywords = CATEGORY_KEYWORDS[categoryId] || [];
    const keywordList = categoryKeywords.join(", ");

    // Analyze the frame with OpenAI Vision
    console.log("[Moderation] Sending frame to OpenAI for analysis...");
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `Analyze this video frame and determine if it matches the category "${categoryId}". 
              
Expected content keywords for this category: ${keywordList}

Video title: "${title}"
Video description: "${description}"

Respond with JSON in this exact format:
{
  "matches": boolean,
  "confidence": number (0-1),
  "detected_content": "brief description of what you see",
  "reason": "explanation"
}

Be lenient - if the content is even somewhat related to the category, mark as matches: true. Only reject if it's clearly wrong or misleading.`,
            },
            {
              type: "image_url",
              image_url: {
                url: `data:image/png;base64,${base64Frame}`,
              },
            },
          ],
        },
      ],
      max_tokens: 200,
    });

    const analysisText = response.choices[0].message.content;
    console.log("[Moderation] OpenAI response:", analysisText);
    
    // Parse the JSON response
    const jsonMatch = analysisText?.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      console.warn("[Moderation] Could not parse JSON from response, approving");
      return { approved: true };
    }

    const analysis = JSON.parse(jsonMatch[0]);
    console.log("[Moderation] Analysis result:", analysis);

    if (!analysis.matches) {
      console.log(`[Moderation] REJECTED: Content does not match category`);
      return {
        approved: false,
        reason: `Video content does not match the "${categoryId}" category. Detected: ${analysis.detected_content}`,
      };
    }

    console.log("[Moderation] APPROVED: Content matches category");
    return { approved: true };
  } catch (error) {
    console.error("[Moderation] Error during moderation:", error);
    // On error, approve the video to avoid blocking uploads
    // In production, you might want to handle this differently
    return { approved: true };
  }
}
