import { ImageGenerationService } from './image-generation.service';

/**
 * What the image model is actually sent.
 *
 * The prompt tests say a step names "attached image 2"; this checks that image 2
 * really is the earlier picture of that pot, by reading the request the Gemini
 * client receives rather than the arguments the service was called with.
 */
const generateContent = jest.fn();
jest.mock('fs', () => ({
  ...jest.requireActual<typeof import('fs')>('fs'),
  mkdirSync: jest.fn(),
  writeFileSync: jest.fn(),
}));
jest.mock('@google/genai', () => ({
  GoogleGenAI: jest.fn().mockImplementation(() => ({
    models: { generateContent },
  })),
}));

type Part = { inlineData?: { mimeType: string; data: string }; text?: string };
interface Request {
  model: string;
  contents: string | Part[];
}

const STEPS = [
  'Cook the fettuccine in a large pot of boiling water, then drain.',
  'Heat oil in a wide sauté pot and fry the bacon.',
  'Add the garlic to the bacon in the same pot.',
  'Add the cream cheese to the pot and stir.',
];
const PLAN = {
  vessels: [
    { name: 'pasta pot', look: 'a tall steel stockpot' },
    { name: 'sauté pot', look: 'a wide black cast-iron sauté pot' },
  ],
  steps: [[0], [1], [1], [1]],
};

const text = (request: Request): string =>
  Array.isArray(request.contents)
    ? request.contents.map((p) => p.text ?? '').join('')
    : request.contents;

/** A JPEG-looking image whose payload says which image call produced it. */
const picture = (n: number) =>
  Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from(`step-${n}`)]);

describe('ImageGenerationService.generateStepImages', () => {
  let imageCalls: Request[];

  beforeEach(() => {
    imageCalls = [];
    generateContent.mockReset();
    generateContent.mockImplementation((request: Request) => {
      if (request.model !== 'gemini-3.1-flash-image') {
        const asked = text(request);
        return Promise.resolve({
          text: asked.includes('List every pot') ? JSON.stringify(PLAN) : '',
        });
      }
      imageCalls.push(request);
      const data = picture(imageCalls.length).toString('base64');
      return Promise.resolve({
        candidates: [{ content: { parts: [{ inlineData: { data } }] } }],
      });
    });
    jest.spyOn(global, 'setTimeout').mockImplementation(((fn: () => void) => {
      fn();
      return 0;
    }) as unknown as typeof setTimeout);
  });

  afterEach(() => jest.restoreAllMocks());

  const run = () =>
    new ImageGenerationService().generateStepImages(
      {
        id: 'r1',
        name: 'El Carbonara Martino',
        tags: ['italian', 'pasta'],
        ingredients: [{ name: 'Bacon' }],
        instructions: STEPS,
      },
      'test-key-not-real-000000',
    );

  const images = (request: Request) =>
    Array.isArray(request.contents)
      ? request.contents.filter((p) => p.inlineData)
      : [];

  it('shows every later sauté-pot step the picture where the pot was first drawn', async () => {
    await run();
    expect(imageCalls).toHaveLength(4);
    for (const call of imageCalls.slice(2)) {
      const sent = images(call);
      expect(sent).toHaveLength(1);
      expect(Buffer.from(sent[0].inlineData!.data, 'base64')).toEqual(
        picture(2),
      );
      expect(sent[0].inlineData!.mimeType).toBe('image/jpeg');
      expect(text(call)).toMatch(
        /Attached image 1 shows the sauté pot in step 2/,
      );
    }
  });

  it('never hands the pasta pot picture to a sauté step', async () => {
    await run();
    for (const call of imageCalls.slice(1)) {
      for (const part of images(call)) {
        expect(Buffer.from(part.inlineData!.data, 'base64')).not.toEqual(
          picture(1),
        );
      }
    }
  });

  it('describes the sauté pot in the same words in each of its steps', async () => {
    await run();
    for (const call of imageCalls.slice(1)) {
      expect(text(call)).toContain(
        'the sauté pot (a wide black cast-iron sauté pot)',
      );
    }
  });

  it('still draws every step when the equipment lookup fails', async () => {
    const inner = generateContent.getMockImplementation() as (
      request: Request,
    ) => Promise<unknown>;
    generateContent.mockImplementation((request: Request) =>
      text(request).includes('List every pot')
        ? Promise.reject(new Error('boom'))
        : inner(request),
    );
    const urls = await run();
    expect(urls.filter(Boolean)).toHaveLength(4);
    expect(imageCalls.every((call) => images(call).length === 0)).toBe(true);
  });
});
