import { GoogleGenAI } from '@google/genai';

export interface CivicAssistantReply {
  authority: 'BBMP' | 'BESCOM / KEB' | 'BBMP / BESCOM';
  severity: 'Low' | 'Medium' | 'High' | 'Critical';
  advice: string;
}

export async function askCivicAssistant(question: string): Promise<CivicAssistantReply> {
  const q = question.trim();
  const lower = q.toLowerCase();

  const fallback = (): CivicAssistantReply => {
    if (lower.includes('spark') || lower.includes('fire') || lower.includes('wire') || lower.includes('transformer') || lower.includes('shock')) {
      return {
        authority: 'BESCOM / KEB',
        severity: 'Critical',
        advice: 'Keep at least 15 ft away, avoid standing water, and call BESCOM 1912 immediately. Report under "Sparking Wire" or "Transformer Hazard".',
      };
    }
    if (lower.includes('pole') || lower.includes('broken') || lower.includes('tilt')) {
      return {
        authority: 'BBMP',
        severity: 'High',
        advice: 'Report under "Broken Pole" with a clear photo and GPS pin so BBMP electrical crew can barricade and replace it.',
      };
    }
    return {
      authority: 'BBMP',
      severity: 'Medium',
      advice: 'Report under "Streetlight Off" or "Dim Light" with pole number/location so the ward electrical team can schedule maintenance.',
    };
  };

  if (!q) return fallback();

  try {
    const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
    const prompt = `You are Namma Belaku AI, a Bengaluru civic electrical & streetlight triage assistant.
User issue: "${q}"
Respond ONLY with valid JSON: {"authority":"BBMP"|"BESCOM / KEB"|"BBMP / BESCOM","severity":"Low"|"Medium"|"High"|"Critical","advice":"concise 1-2 sentence safety & reporting guidance"}.`;
    const res = await ai.models.generateContent({ model: 'gemini-3.5-flash-lite', contents: prompt });
    const text = (res.text || '').replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(text);
    if (parsed?.authority && parsed?.severity && parsed?.advice) {
      return parsed as CivicAssistantReply;
    }
    return fallback();
  } catch {
    return fallback();
  }
}

export interface AIAnalysisResult {
  isValidCivicIssue: boolean;
  rejectionReason?: string;
  detectedObject?: string;
  category:
    | 'Streetlight Off'
    | 'Broken Pole'
    | 'Sparking Wire'
    | 'Dim Light'
    | 'Exposed Wiring'
    | 'Transformer Hazard'
    | 'Invalid / Non-Service';
  severity: 'Low' | 'Medium' | 'High' | 'Critical';
  title: string;
  description: string;
  hazardNote: string;
}

const GEMINI_API_KEY =
  process.env.EXPO_PUBLIC_GEMINI_API_KEY ||
  'AIzaSyA3Cy4jmifGWpgp-TgNleveAQqmMSDzBlE';

// List of non-civic / forbidden keywords for local heuristic verification
const NON_CIVIC_KEYWORDS = [
  'selfie',
  'human',
  'person',
  'people',
  'face',
  'portrait',
  'man',
  'woman',
  'boy',
  'girl',
  'baby',
  'dog',
  'cat',
  'pet',
  'animal',
  'bird',
  'plant',
  'flower',
  'garden',
  'car',
  'vehicle',
  'bike',
  'motorcycle',
  'bicycle',
  'scooter',
  'laptop',
  'computer',
  'mobile',
  'phone',
  'keyboard',
  'furniture',
  'chair',
  'table',
  'desk',
  'bed',
  'room',
  'bedroom',
  'living room',
  'kitchen',
  'food',
  'coffee',
  'tea',
  'bottle',
  'shoe',
  'clothing',
  'dress',
  'shirt',
  'book',
  'paper',
  'document',
  'meme',
];

function getFallbackAnalysis(userNotes?: string): AIAnalysisResult {
  const notes = (userNotes || '').toLowerCase();

  // 1. Strict rejection check for non-civic objects, humans, living things
  for (const term of NON_CIVIC_KEYWORDS) {
    if (notes.includes(term)) {
      return {
        isValidCivicIssue: false,
        detectedObject: `Non-Civic Subject (${term})`,
        rejectionReason: `Image/report contains a ${term} or non-electrical everyday object. Namma Belaku strictly audits and accepts outdoor streetlight, power cable, and electrical transformer utility hazards only.`,
        category: 'Invalid / Non-Service',
        severity: 'Low',
        title: 'Non-Civic Object Rejected',
        description: 'Image does not depict street electrical, lighting, or power distribution infrastructure.',
        hazardNote: 'Please capture a clear photo of outdoor streetlights, utility poles, wires, or transformers.',
      };
    }
  }

  // 2. Sparking / Arc hazard
  if (
    notes.includes('spark') ||
    notes.includes('fire') ||
    notes.includes('smoke') ||
    notes.includes('shock') ||
    notes.includes('blast')
  ) {
    return {
      isValidCivicIssue: true,
      detectedObject: 'Overhead Electrical Sparking Cable',
      category: 'Sparking Wire',
      severity: 'Critical',
      title: 'Active Electrical Sparking / Arc Hazard',
      description: 'Potential live short circuit detected. Immediate power cut and lineman response required.',
      hazardNote: 'CAUTION: Maintain a minimum 15-foot distance. Keep children away from standing water.',
    };
  }

  // 3. Exposed / Dangling wires
  if (
    notes.includes('hang') ||
    notes.includes('wire') ||
    notes.includes('dangl') ||
    notes.includes('touch') ||
    notes.includes('cable')
  ) {
    return {
      isValidCivicIssue: true,
      detectedObject: 'Exposed / Low-Hanging Distribution Wire',
      category: 'Exposed Wiring',
      severity: 'High',
      title: 'Low Hanging / Dangling Electrical Cable',
      description: 'Overhead distribution wire hanging low across street, creating pedestrian and vehicular hazard.',
      hazardNote: 'Do not attempt to lift or touch cables with umbrellas or metal poles.',
    };
  }

  // 4. Broken / Leaning utility pole
  if (
    notes.includes('fall') ||
    notes.includes('broke') ||
    notes.includes('lean') ||
    notes.includes('pole') ||
    notes.includes('hit') ||
    notes.includes('crack')
  ) {
    return {
      isValidCivicIssue: true,
      detectedObject: 'Damaged Utility Pole Mast',
      category: 'Broken Pole',
      severity: 'High',
      title: 'Damaged / Leaning Streetlight Mast',
      description: 'Structural compromise on concrete/steel streetlight pole with risk of collapse.',
      hazardNote: 'Vehicle drivers advised to slow down. Cordon off the curb area.',
    };
  }

  // 5. Transformer hazard / Feeder box
  if (
    notes.includes('transformer') ||
    notes.includes('feeder') ||
    notes.includes('oil') ||
    notes.includes('fuse') ||
    notes.includes('junction')
  ) {
    return {
      isValidCivicIssue: true,
      detectedObject: 'Distribution Transformer / Feeder Pillar Box',
      category: 'Transformer Hazard',
      severity: 'Critical',
      title: 'Distribution Transformer Hazard',
      description: 'Defect or overheating detected at distribution transformer or feeder pillar box.',
      hazardNote: 'High-voltage risk: keep clear of transformer fencing and ground rods.',
    };
  }

  // 6. Flickering / Dim light
  if (
    notes.includes('blink') ||
    notes.includes('dim') ||
    notes.includes('flick') ||
    notes.includes('low light')
  ) {
    return {
      isValidCivicIssue: true,
      detectedObject: 'Streetlight Luminaire / LED Fixture',
      category: 'Dim Light',
      severity: 'Low',
      title: 'Flickering / Dim LED Streetlight',
      description: 'LED driver degradation or fluctuating phase voltage causing intermittent illumination.',
      hazardNote: 'Safe for pedestrians, requires driver or bulb replacement on next maintenance round.',
    };
  }

  // Default civic issue: Streetlight Off
  return {
    isValidCivicIssue: true,
    detectedObject: 'Streetlight Pole / Luminaire',
    category: 'Streetlight Off',
    severity: 'Medium',
    title: 'Streetlight Completely Non-Functional',
    description: 'Blackout spot on public thoroughfare. Phase feeder trip or bulb failure suspected.',
    hazardNote: 'Dark spot reported at night. Pedestrians advised to use portable flashlight.',
  };
}

export async function analyzeIssueWithGemini(
  userNotes?: string,
  imageBase64?: string
): Promise<AIAnalysisResult> {
  const isKeyPlaceholder =
    !GEMINI_API_KEY ||
    GEMINI_API_KEY === 'your_gemini_api_key' ||
    GEMINI_API_KEY.includes('your_');

  if (isKeyPlaceholder) {
    if (imageBase64) {
      return {
        isValidCivicIssue: false,
        detectedObject: 'Unverified Image',
        rejectionReason: 'Gemini AI Vision is not configured. Cannot verify that this photo shows a streetlight or electrical hazard.',
        category: 'Invalid / Non-Service',
        severity: 'Low',
        title: 'AI Verification Unavailable',
        description: 'Photo could not be verified as civic electrical infrastructure.',
        hazardNote: 'Please configure Gemini API key to verify streetlight photos.',
      };
    }
    return getFallbackAnalysis(userNotes);
  }

  const prompt = `You are "Namma Belaku Civic Inspector & Infrastructure Guard", an AI vision classifier for Bengaluru civic electrical & streetlight maintenance (BBMP & BESCOM).

STRICT AUDIT RULE:
Judge whether this image or citizen report depicts legitimate outdoor/street electrical utility infrastructure or hazards.

ACCEPTED INFRASTRUCTURE CATEGORIES:
1. "Streetlight Off" - Public streetlight pole, LED fitting, or street luminaire that is dead/unlit.
2. "Broken Pole" - Leaning, knocked over, or structurally cracked concrete/metal street utility pole.
3. "Sparking Wire" - Overhead wire arcing, electrical sparks, fire on power cable, or short-circuit.
4. "Dim Light" - Low illumination, flickering, or blinking street lamp fixture.
5. "Exposed Wiring" - Low-hanging, snapped, dangling electrical cables, or open pole base inspection door with wires exposed.
6. "Transformer Hazard" - Distribution transformer, feeder pillar box, high-tension junction, oil leak, or blown fuse on distribution pole.

STRICT REJECTIONS (MUST SET "isValidCivicIssue": false):
- Human photos: Selfies, portraits, people, faces, crowds, limbs, body parts.
- Living things: Animals, pets (dogs, cats, birds), wildlife, house plants, flowers, trees without high-tension wires.
- Non-electrical devices or everyday objects: Phones, laptops, cars, motorbikes, bicycles, furniture, food, kitchenware, indoor household rooms, shoes, clothing, documents, memes.
- Non-civic or unrelated photos: Any image that does not depict street electrical, lighting, or power distribution infrastructure.

Citizen text notes: "${userNotes || 'Inspect captured image for civic electrical / streetlight defect.'}"

Return STRICTLY a JSON object (no markdown backticks, no explanatory text):
{
  "isValidCivicIssue": true | false,
  "detectedObject": "Specific primary subject identified in photo (e.g. 'Streetlight LED Luminaire', 'Transformer Pillar Box', 'Overhead 11kV Wire', 'Human Selfie Portrait', 'Domestic Dog', 'Automobile', 'Office Desk')",
  "rejectionReason": "If isValidCivicIssue is false, state clearly why rejected (e.g. 'Photo depicts a human selfie rather than civic electrical infrastructure. Only streetlights, power lines, and transformers are accepted.'). If true, leave as empty string.",
  "category": "Streetlight Off" | "Broken Pole" | "Sparking Wire" | "Dim Light" | "Exposed Wiring" | "Transformer Hazard" | "Invalid / Non-Service",
  "severity": "Low" | "Medium" | "High" | "Critical",
  "title": "Concise issue title under 7 words",
  "description": "Clear actionable summary of the damage and repair needed under 25 words",
  "hazardNote": "Immediate public safety caution under 18 words"
}`;

  try {
    const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
    const contents: any[] = [];

    if (imageBase64 && imageBase64.startsWith('data:image')) {
      const match = imageBase64.match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/);
      if (match) {
        contents.push({
          inlineData: {
            mimeType: match[1],
            data: match[2],
          },
        });
      }
    }
    contents.push(prompt);

    // Primary: gemini-3.5-flash-lite, fallbacks: gemini-3.8-flash, gemini-4-hydrogen
    let rawText = '';
    const candidateModels = ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-4-hydrogen'];
    let lastModelErr: unknown = null;
    for (const modelId of candidateModels) {
      try {
        const response = await ai.models.generateContent({
          model: modelId,
          contents,
        });
        rawText = response.text || '';
        if (rawText) break;
      } catch (modelErr) {
        lastModelErr = modelErr;
        console.warn(`${modelId} call failed, trying next fallback:`, modelErr);
      }
    }
    if (!rawText && lastModelErr) {
      throw lastModelErr;
    }

    const clean = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(clean);

    const isValid = parsed.isValidCivicIssue === true;
    return {
      isValidCivicIssue: isValid,
      detectedObject: parsed.detectedObject || (isValid ? 'Civic Utility Asset' : 'Non-Civic Subject'),
      rejectionReason: isValid ? undefined : (parsed.rejectionReason || 'The captured image does not show a valid civic electrical or streetlight utility issue.'),
      category: parsed.category || (isValid ? 'Streetlight Off' : 'Invalid / Non-Service'),
      severity: parsed.severity || (isValid ? 'Medium' : 'Low'),
      title: parsed.title || (isValid ? 'Streetlight Issue Detected' : 'Non-Civic Image Rejected'),
      description: parsed.description || (isValid ? 'Field inspection recommended.' : 'Image does not match electrical maintenance scope.'),
      hazardNote: parsed.hazardNote || (isValid ? 'Keep safe distance from damaged electrical fixtures.' : 'Please capture a clear photo of street utility infrastructure.'),
    };
  } catch (error) {
    console.warn('Gemini API call failed:', error);
    // Never blindly accept an unverified photo as a valid streetlight issue
    if (imageBase64) {
      return {
        isValidCivicIssue: false,
        detectedObject: 'Unverified Image',
        rejectionReason:
          'Could not verify this photo with Gemini AI Vision. Please check your internet connection and capture a clear photo of an outdoor streetlight, utility pole, wire, or transformer.',
        category: 'Invalid / Non-Service',
        severity: 'Low',
        title: 'Photo Verification Failed',
        description: 'Image could not be verified as civic electrical or streetlight infrastructure.',
        hazardNote: 'Only verified streetlight, power cable, and transformer photos are accepted.',
      };
    }
    return getFallbackAnalysis(userNotes);
  }
}
