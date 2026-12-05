import { cuisineOf, isDrink } from '../recipe/recipe-tags.js';

export interface HeroImageRecipe {
  name: string;
  description: string;
  tags: string[];
  ingredients: Array<{ name: string }>;
}

const MAX_NAMED_INGREDIENTS = 5;

/** The prompt for a recipe's hero image: a glass for a drink, a plate for food. */
export function heroImagePrompt(recipe: HeroImageRecipe): string {
  const ingredientNames = recipe.ingredients
    .slice(0, MAX_NAMED_INGREDIENTS)
    .map((i) => i.name)
    .join(', ');

  if (isDrink(recipe.tags)) {
    return (
      `Professional cocktail photography of ${recipe.name}. ${recipe.description}. ` +
      `Made with: ${ingredientNames}. ` +
      `The drink served in a ${glassFor(recipe.tags, recipe.ingredients)} with its garnish, on a home bar counter, ` +
      `condensation on the glass, soft moody lighting, shallow depth of field, ` +
      `vibrant colors. Photorealistic, no text or watermarks.`
    );
  }

  const cuisine = cuisineOf(recipe.tags);
  return (
    `Professional food photography of ${recipe.name}. ${recipe.description}. ` +
    `Key ingredients visible: ${ingredientNames}. ` +
    (cuisine
      ? `${cuisine.charAt(0).toUpperCase() + cuisine.slice(1)} cuisine style. `
      : '') +
    `Shot from above at 45 degrees, natural warm lighting, beautiful plating on a rustic wooden table, ` +
    `shallow depth of field, appetizing and vibrant colors. High-end restaurant presentation. ` +
    `Photorealistic, no text or watermarks.`
  );
}

/** A drink's glass is chosen here, so every image of it can show the same one. */
const TROPICAL_WORDS = ['pineapple', 'coconut', 'frozen', 'tiki', 'tropical'];
const COUPE_WORDS = ['sour', 'martini', 'daiquiri', 'cosmopolitan'];

export type GlassName = 'hurricane glass' | 'coupe glass' | 'rocks glass';

/**
 * The one glass a drink is shown in.
 *
 * Decided from the recipe, not left to the image model: asked fresh for every
 * frame it picked a tulip, a tumbler, a jug, a straight glass and a copper mug
 * for the same cocktail.
 */
export function glassFor(
  tags: readonly string[],
  ingredients: ReadonlyArray<{ name: string }>,
): GlassName {
  const words = [...tags, ...ingredients.map((i) => i.name)].map((w) =>
    w.toLowerCase(),
  );
  const mentions = (needles: string[]): boolean =>
    words.some((word) => needles.some((needle) => word.includes(needle)));

  if (mentions(TROPICAL_WORDS)) return 'hurricane glass';
  if (mentions(COUPE_WORDS)) return 'coupe glass';
  return 'rocks glass';
}

export interface StepImageRecipe {
  name: string;
  tags: string[];
  ingredients: Array<{ name: string }>;
}

export interface StepImageRequest {
  /** Zero-based position of the step. */
  index: number;
  total: number;
  text: string;
  /** True when the hero photograph is attached to the same request. */
  hasReference: boolean;
  /** What the drink's glass holds at this step; ignored for food. */
  glassState?: GlassState;
  /** Whether the garnish has been added by this step; ignored for food. */
  garnished?: boolean;
  /** The step before this one, so a bare "it" has something to point at. */
  previousText?: string;
  /** This step rewritten to stand on its own, when the model supplied one. */
  scene?: string;
  /** The pots, pans and boards in view in this step, each with its fixed look; food only. */
  vessels?: readonly Vessel[];
  /**
   * Earlier step images attached after the hero, in attachment order, each
   * showing one of this step's vessels as it was first drawn; food only.
   */
  vesselReferences?: ReadonlyArray<{ vessel: Vessel; step: number }>;
}

/** One fixed description, so the cook looks the same in every frame. */
const COOK =
  'a home cook with short dark hair, wearing a plain grey linen apron over a white t-shirt';

const NO_PRINTED_TEXT =
  'No printed text, labels, logos or brand names anywhere, including on bottles, cartons and packaging.';

/** The first and last step show the cook; the ones between show hands only. */
function showsCook(index: number, total: number): boolean {
  return index === 0 || index === total - 1;
}

function cookClause(index: number, total: number): string {
  return showsCook(index, total)
    ? `Show the cook (${COOK}) from the chest up, one person only, with both arms ` +
        `attached to the body and exactly two hands — never a detached or floating hand. `
    : `Show only the hands and forearms of one cook, each arm attached to a person ` +
        `standing just outside the frame — never a detached or floating hand, ` +
        `never more than two hands, no faces. `;
}

/**
 * The prompt for one step image.
 *
 * Each step is its own request, so everything that has to stay the same across
 * the set is stated here and, where possible, shown: the hero photograph rides
 * along as a reference, and the wording below tells the model to match it.
 */
export function stepImagePrompt(
  recipe: StepImageRecipe,
  request: StepImageRequest,
): string {
  const { index, total, text, hasReference, glassState, garnished } = request;
  const scene = request.scene ? `In this step: ${request.scene} ` : '';
  const previous = request.previousText
    ? `The previous step, for context only (do not depict it): ${request.previousText} `
    : '';
  const reference = hasReference
    ? isDrink(recipe.tags)
      ? `Match the attached reference photograph exactly: the same ` +
        `glass shape and style, not its contents, the same garnish and bar, ` +
        `the same lighting and colours. `
      : `The first attached reference photograph is the finished dish: match its ` +
        `serving dishes, kitchen, lighting and colours. `
    : '';

  if (isDrink(recipe.tags)) {
    const glass = glassFor(recipe.tags, recipe.ingredients);
    return (
      `Cocktail preparation for "${recipe.name}" — Step ${index + 1}: ${text} ` +
      scene +
      glassStateSentence(glassState, hasReference) +
      previous +
      reference +
      `The drink's glass is always the same ${glass}; show no other glass, ` +
      `mug or vessel for it, and no paper umbrellas or straws unless this step says so. ` +
      (garnished === false
        ? 'No garnish yet — none on the glass and none beside it. '
        : '') +
      cookClause(index, total) +
      `A home bar counter, soft warm lighting, close-up. ` +
      NO_PRINTED_TEXT +
      ` Photorealistic.`
    );
  }

  const cuisine = cuisineOf(recipe.tags);
  return (
    `Step ${index + 1} of "${recipe.name}": ${text} ` +
    scene +
    previous +
    (cuisine
      ? `${cuisine.charAt(0).toUpperCase() + cuisine.slice(1)} cuisine. `
      : '') +
    reference +
    cookwareClause(request, hasReference) +
    cookClause(index, total) +
    `A home kitchen, warm natural lighting, close-up action shot. ` +
    NO_PRINTED_TEXT +
    ` Photorealistic.`
  );
}

export interface ReferenceImage {
  mimeType: string;
  data: string;
}

/**
 * Text alone, or the reference photographs followed by the text.
 *
 * Order is meaning: the prompt calls them "the first attached", "attached image
 * 2" and so on, so they go out exactly in the order given.
 */
export function geminiContents(
  prompt: string,
  references: readonly ReferenceImage[] = [],
): string | Array<{ inlineData: ReferenceImage } | { text: string }> {
  if (references.length === 0) return prompt;
  return [
    ...references.map((inlineData) => ({ inlineData })),
    { text: prompt },
  ];
}

/**
 * The real type of an image, read from its first bytes.
 *
 * Files are saved as `.png` whatever the model sent, and newer models may send
 * JPEG. A reference sent back labelled with the wrong type is a request the API
 * can reject, so the label comes from the bytes, not the file name.
 */
export function imageMimeType(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  const ascii = (from: number, to: number) =>
    String.fromCharCode(...bytes.subarray(from, to));
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  return 'image/png';
}

/** One part of a model response, as far as picking the image out of it goes. */
export interface ResponsePart {
  thought?: boolean;
  inlineData?: { data?: string };
}

/**
 * The finished image in a response, or undefined when there is none.
 *
 * Gemini 3 image models think before they draw and can return draft images
 * marked as thoughts ahead of the real one. Taking the first image found would
 * save a draft, so thoughts are skipped and the last image wins.
 */
export function finalImageData(
  parts: readonly ResponsePart[] | undefined,
): string | undefined {
  const images = (parts ?? []).filter(
    (part) => !part.thought && part.inlineData?.data,
  );
  return images.at(-1)?.inlineData?.data;
}

/**
 * The file name a hero URL points at, or undefined if it is not one we wrote.
 *
 * Only `<id>.png` is accepted — letters, digits, underscore and hyphen — so a
 * stored URL can never be used to read a file outside the images folder.
 */
export function referenceFilename(heroUrl?: string): string | undefined {
  const filename = heroUrl?.split('/').pop();
  return filename && /^[\w-]+\.png$/.test(filename) ? filename : undefined;
}

export type GlassState = 'absent' | 'ice' | 'filled';

/**
 * What the glass holds in this step, stated plainly and placed first.
 *
 * A filled glass is described as holding the reference's drink: told only to
 * match the glass's shape, the model drew an empty one in a step that was
 * about grating nutmeg over a finished drink.
 */
function glassStateSentence(
  state: GlassState | undefined,
  hasReference: boolean,
): string {
  switch (state) {
    case 'absent':
      return 'The glass is not in the shot in this step — show only the bar tools and ingredients. ';
    case 'ice':
      return 'If the glass is visible it holds only ice and no drink. ';
    case 'filled':
      return (
        'The glass is filled with the finished drink — full to just below the rim, never empty or clear. ' +
        (hasReference
          ? 'It holds the same drink as the reference photograph. '
          : '')
      );
    default:
      return '';
  }
}

const FILLED_STEP =
  /\b(strain\w*|serv(e|ed|ing)|garnish(ed)? (the|with|your|it)|perch\w*|float\w*|top(ped)? (it )?(off|with)|over the top|on the rim|sip\w*|pour\w* (\w+ ){0,3}into (\w+[ -]){0,3}glass)\b/i;
const ICED_GLASS_STEP = /\b(ice|chill\w*)\b/i;
const BAR_TOOL_STEP =
  /\b(shak\w*|shaker|jigger|measure\w*|muddl\w*|blend\w*|stir\w*)\b/i;

/**
 * What a step says is in the glass, or undefined when the text does not say.
 *
 * Undefined is a real answer: those steps go to the model, and only those. The
 * rules are deliberately narrow — a wrong confident answer here would never be
 * second-guessed — and read English, the language the images are made from.
 */
export function classifyGlassState(text: string): GlassState | undefined {
  if (FILLED_STEP.test(text)) return 'filled';
  const withoutMixingGlass = text.replace(/mixing glass/gi, '');
  if (/\bglass\b/i.test(withoutMixingGlass) && ICED_GLASS_STEP.test(text)) {
    return 'ice';
  }
  if (BAR_TOOL_STEP.test(text)) return 'absent';
  return undefined;
}

/**
 * One state per step, from the rules first and the model second.
 *
 * A step neither could read inherits the one before it. A filled glass is never
 * emptied again — a later line about shaking describes the text, not the glass —
 * but an iced one can leave the shot for the shaker steps.
 */
export function resolveGlassStates(
  fromRules: ReadonlyArray<GlassState | undefined>,
  fromModel: ReadonlyArray<GlassState | undefined> = [],
): GlassState[] {
  const states: GlassState[] = [];
  let current: GlassState = 'absent';
  fromRules.forEach((rule, index) => {
    const read = rule ?? fromModel[index];
    // Only a filled glass is permanent. An iced one can be set aside while the
    // shaker is worked, which is exactly what a step about shaking says.
    if (read && current !== 'filled') current = read;
    states.push(current);
  });
  return states;
}

/** The question put to the model for the steps the rules could not read. */
export function glassStatesPrompt(steps: readonly string[]): string {
  return (
    `Below are the numbered steps of a cocktail recipe. For each step say what ` +
    `the serving glass holds at the END of that step: "absent" if the glass has not ` +
    `been used or shown yet, "ice" if it only holds ice, "filled" if the drink has ` +
    `been poured into it. Answer with a JSON array of exactly ${steps.length} ` +
    `strings and nothing else.\n\n` +
    steps.map((step, i) => `${i + 1}. ${step}`).join('\n')
  );
}

/** The model's answer as states, or undefined if it cannot be lined up with the steps. */
export function parseGlassStates(
  raw: string | undefined,
  count: number,
): Array<GlassState | undefined> | undefined {
  const start = raw?.indexOf('[') ?? -1;
  const end = raw?.lastIndexOf(']') ?? -1;
  if (!raw || start < 0 || end < start) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw.slice(start, end + 1));
    if (!Array.isArray(parsed) || parsed.length !== count) return undefined;
    const values: unknown[] = parsed;
    return values.map((value): GlassState | undefined =>
      value === 'absent' || value === 'ice' || value === 'filled'
        ? value
        : undefined,
    );
  } catch {
    return undefined;
  }
}

const GARNISH_STEP =
  /\b(garnish\w*|perch\w*|wheel|slices?|wedge|sprig|twist|on the rim)\b/i;

/** For each step, whether the garnish has been added by then. Once on, it stays. */
export function garnishShown(steps: readonly string[]): boolean[] {
  let added = false;
  return steps.map((step) => {
    added = added || GARNISH_STEP.test(step);
    return added;
  });
}

/** A scene is one or two sentences; anything longer is the model rambling. */
const MAX_SCENE_CHARS = 400;

/**
 * The question that turns each step into something a picture can be made from.
 *
 * Steps are written for a reader who has the whole recipe in mind: "scatter
 * cheese over it" has no noun in it. Each image is a separate request that only
 * sees its own sentence, and drew the cheese over the pot of meat.
 */
export function sceneRewritePrompt(
  recipeName: string,
  steps: readonly string[],
): string {
  return (
    `Below are the numbered steps of the recipe "${recipeName}". Rewrite each one ` +
    `as a single self-contained sentence describing what a photograph of that ` +
    `moment shows. Replace every pronoun such as "it" or "them" with the thing it ` +
    `refers to, name the pan, pot or other vessel in use, and say what is in it at ` +
    `that point. Do not add ingredients or actions the recipe does not mention. ` +
    `Answer with a JSON array of exactly ${steps.length} strings and nothing else.\n\n` +
    steps.map((step, i) => `${i + 1}. ${step}`).join('\n')
  );
}

/** The model's rewrite as scenes, or undefined if it cannot be lined up with the steps. */
export function parseScenes(
  raw: string | undefined,
  count: number,
): Array<string | undefined> | undefined {
  const start = raw?.indexOf('[') ?? -1;
  const end = raw?.lastIndexOf(']') ?? -1;
  if (!raw || start < 0 || end < start) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw.slice(start, end + 1));
    if (!Array.isArray(parsed) || parsed.length !== count) return undefined;
    const values: unknown[] = parsed;
    return values.map((value): string | undefined => {
      if (typeof value !== 'string') return undefined;
      const scene = value.trim();
      return scene.length > 0 && scene.length <= MAX_SCENE_CHARS
        ? scene
        : undefined;
    });
  } catch {
    return undefined;
  }
}

/** A pot, pan, bowl or board the food is in or on, with the one look it keeps. */
export interface Vessel {
  name: string;
  look: string;
}

/** Every vessel the recipe uses, and which of them are in view at each step. */
export interface EquipmentPlan {
  vessels: Vessel[];
  /** Per step, indices into `vessels`. */
  byStep: number[][];
}

const MAX_VESSELS = 8;
const MAX_VESSEL_NAME_CHARS = 60;
const MAX_VESSEL_LOOK_CHARS = 250;

/**
 * The question that fixes what each pot and pan looks like, once per recipe.
 *
 * Each step image is its own request, and "the sauté pot" in four prompts gave
 * four different pots. Deciding the look once, in words, gives every step the
 * same description to draw from.
 */
export function equipmentPrompt(
  recipeName: string,
  steps: readonly string[],
): string {
  return (
    `Below are the numbered steps of the recipe "${recipeName}". List every pot, ` +
    `pan, bowl, baking dish, cutting board or other vessel the food is in or on. ` +
    `A vessel the recipe uses again ("the same pot", "the pot", "the bowl") is ONE ` +
    `entry, not a new one. For each give a short "name" and a "look": one sentence ` +
    `fixing its appearance for a photographer — material, colour, size, shape, ` +
    `handles and lid. Make vessels that appear in the same recipe clearly different ` +
    `from one another. Then, for each step, list the vessels in view by their ` +
    `position in your list, counting from 0; an empty list if none. ` +
    `Answer with JSON only, in the form ` +
    `{"vessels":[{"name":"...","look":"..."}],"steps":[[0],[0,1]]}, ` +
    `with exactly ${steps.length} entries in "steps".\n\n` +
    steps.map((step, i) => `${i + 1}. ${step}`).join('\n')
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function boundedText(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  return text.length > 0 && text.length <= max ? text : undefined;
}

/**
 * The model's equipment answer, or undefined if it cannot be lined up with the
 * steps. A vessel without a usable name or look is dropped and the step lists
 * renumbered around it, so an index never points at the wrong pot.
 */
export function parseEquipment(
  raw: string | undefined,
  count: number,
): EquipmentPlan | undefined {
  const start = raw?.indexOf('{') ?? -1;
  const end = raw?.lastIndexOf('}') ?? -1;
  if (!raw || start < 0 || end < start) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.slice(start, end + 1));
  } catch {
    return undefined;
  }
  if (!isRecord(parsed)) return undefined;
  const rawVessels: unknown = parsed.vessels;
  const rawSteps: unknown = parsed.steps;
  if (!Array.isArray(rawVessels) || !Array.isArray(rawSteps)) return undefined;
  if (rawSteps.length !== count) return undefined;

  const vessels: Vessel[] = [];
  const renumber = new Map<number, number>();
  (rawVessels as unknown[]).slice(0, MAX_VESSELS).forEach((entry, i) => {
    if (!isRecord(entry)) return;
    const name = boundedText(entry.name, MAX_VESSEL_NAME_CHARS);
    const look = boundedText(entry.look, MAX_VESSEL_LOOK_CHARS);
    if (!name || !look) return;
    renumber.set(i, vessels.length);
    vessels.push({ name, look });
  });
  if (vessels.length === 0) return undefined;

  const byStep = (rawSteps as unknown[]).map((entry) => {
    if (!Array.isArray(entry)) return [];
    const indices = (entry as unknown[])
      .map((value) =>
        typeof value === 'number' ? renumber.get(value) : undefined,
      )
      .filter((value): value is number => value !== undefined);
    return [...new Set(indices)];
  });
  return { vessels, byStep };
}

const MAX_VESSEL_REFERENCES = 3;

/**
 * For one step, which earlier step image to show for each of its vessels.
 *
 * Always the FIRST image that showed the vessel, never the latest: every later
 * step is then compared with the same picture, so a small change in one frame
 * cannot be copied forward and grow into a different pot by the last step.
 * Steps whose image failed are skipped. One reference per vessel, at most three.
 */
export function vesselReferenceSteps(
  byStep: readonly (readonly number[])[],
  index: number,
  hasImage: (step: number) => boolean,
): Array<{ vessel: number; step: number }> {
  const references: Array<{ vessel: number; step: number }> = [];
  for (const vessel of byStep[index] ?? []) {
    const step = byStep
      .slice(0, index)
      .findIndex((inView, i) => inView.includes(vessel) && hasImage(i));
    if (step >= 0) references.push({ vessel, step });
    if (references.length === MAX_VESSEL_REFERENCES) break;
  }
  return references;
}

/**
 * What the cookware in this step looks like, and which attached images show it.
 *
 * Without an equipment plan this falls back to the old general instruction,
 * which is all a step had before.
 */
function cookwareClause(request: StepImageRequest, hasHero: boolean): string {
  const vessels = request.vessels ?? [];
  if (vessels.length === 0) {
    return `Use one pot or pan per cooking stage and keep it the same wherever it appears. `;
  }
  const listed = vessels
    .map((vessel) => `the ${vessel.name} (${vessel.look})`)
    .join('; ');
  const offset = hasHero ? 2 : 1;
  const shown = (request.vesselReferences ?? [])
    .map(
      ({ vessel, step }, i) =>
        `Attached image ${i + offset} shows the ${vessel.name} in step ${step + 1}: ` +
        `draw that exact same ${vessel.name} — same shape, size, material, colour ` +
        `and handles — but holding what it holds now, seen fresh; do not copy the ` +
        `rest of that picture. `,
    )
    .join('');
  return (
    `The cookware in this step is ${listed}. It looks exactly like this in every ` +
    `step of the recipe; show no other pot or pan. ` +
    shown
  );
}
