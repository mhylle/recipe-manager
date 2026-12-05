import {
  classifyGlassState,
  equipmentPrompt,
  finalImageData,
  geminiContents,
  imageMimeType,
  parseEquipment,
  vesselReferenceSteps,
  garnishShown,
  glassStatesPrompt,
  parseGlassStates,
  parseScenes,
  sceneRewritePrompt,
  resolveGlassStates,
  glassFor,
  heroImagePrompt,
  referenceFilename,
  stepImagePrompt,
} from './image-prompts.js';

const recipe = {
  name: 'Frozen Limoncello Colada',
  description: 'A frozen pineapple and coconut cocktail.',
  tags: ['drink', 'cocktail'],
  ingredients: [{ name: 'Malibu' }, { name: 'Vodka' }],
};

describe('heroImagePrompt', () => {
  it('photographs a drink as a drink, in a glass', () => {
    const prompt = heroImagePrompt(recipe);
    expect(prompt).toContain('Frozen Limoncello Colada');
    expect(prompt).toMatch(/cocktail|drink/i);
    expect(prompt).toMatch(/glass/i);
    expect(prompt).not.toMatch(/plating|restaurant presentation/i);
  });

  it('keeps the plated-dish prompt for food', () => {
    const prompt = heroImagePrompt({
      ...recipe,
      name: 'Lasagne',
      tags: ['italian', 'main'],
    });
    expect(prompt).toMatch(/plating/i);
    expect(prompt).toContain('Italian cuisine style');
    expect(prompt).not.toMatch(/glass/i);
  });
});

const names = (...n: string[]) => n.map((name) => ({ name }));

describe('glassFor', () => {
  it('puts tropical drinks in a hurricane glass, whatever else is true', () => {
    expect(
      glassFor(['drink', 'rum'], names('Dark rum', 'Pineapple juice')),
    ).toBe('hurricane glass');
    expect(glassFor(['drink', 'frozen'], names('Vodka'))).toBe(
      'hurricane glass',
    );
  });

  it('gives a stirred or sour drink its own glass', () => {
    expect(glassFor(['drink', 'sour'], names('Gin', 'Lemon juice'))).toBe(
      'coupe glass',
    );
  });

  it('falls back to one plain glass rather than leaving it to the model', () => {
    expect(glassFor(['drink'], names('Gin', 'Campari', 'Vermouth'))).toBe(
      'rocks glass',
    );
  });

  it('is the same answer every time for the same recipe', () => {
    const a = glassFor(['drink'], names('Gin'));
    expect(glassFor(['drink'], names('Gin'))).toBe(a);
  });
});

describe('hero prompt for a drink', () => {
  it('names the glass', () => {
    expect(
      heroImagePrompt({
        ...recipe,
        ingredients: names('Malibu', 'Pineapple juice'),
      }),
    ).toContain('hurricane glass');
  });
});

describe('stepImagePrompt', () => {
  const food = {
    name: 'Birria',
    tags: ['mexican', 'beef'],
    ingredients: names('Beef', 'Chillies'),
  };
  const drink = {
    name: 'Painkiller',
    tags: ['drink', 'cocktail', 'rum'],
    ingredients: names('Dark rum', 'Pineapple juice', 'Coconut milk'),
  };
  const step = (
    recipe: typeof food,
    index: number,
    text = 'Do the thing.',
    hasReference = true,
    total = 6,
  ) => stepImagePrompt(recipe, { index, total, text, hasReference });

  it('carries the step text and number', () => {
    const prompt = step(food, 2, 'Brown the meat.');
    expect(prompt).toContain('Step 3');
    expect(prompt).toContain('Brown the meat.');
  });

  it('never allows a detached hand, in any step', () => {
    for (const index of [0, 1, 3, 5]) {
      expect(step(food, index)).toMatch(/never a (detached|floating)/i);
    }
  });

  it('shows only hands in the middle steps, attached to someone, no faces', () => {
    const prompt = step(food, 2);
    expect(prompt).toMatch(/only the hands and forearms/i);
    expect(prompt).toMatch(/attached to a person/i);
    expect(prompt).toMatch(/no faces/i);
    expect(prompt).not.toMatch(/chest up/i);
  });

  it('shows the cook in the first and the last step', () => {
    for (const index of [0, 5]) {
      expect(step(food, index)).toMatch(/chest up/i);
    }
    expect(step(food, 2)).not.toMatch(/chest up/i);
  });

  it('shows the cook when there is only one step', () => {
    expect(step(food, 0, 'Stir.', true, 1)).toMatch(/chest up/i);
  });

  it('describes the cook the same way in every frame they appear in', () => {
    const cook = (p: string) => /home cook[^.]*apron[^.]*/i.exec(p)?.[0];
    expect(cook(step(food, 0))).toBeDefined();
    expect(cook(step(food, 0))).toBe(cook(step(food, 5)));
    expect(cook(step(drink, 0))).toBe(cook(step(food, 0)));
  });

  it('forbids printed text, labels and brand names', () => {
    expect(step(food, 1)).toMatch(/no (printed )?text.*labels/i);
  });

  it('points at the reference photograph only when one is attached', () => {
    expect(step(food, 1)).toMatch(/reference photograph/i);
    expect(step(food, 1, 'x', false)).not.toMatch(/reference/i);
  });

  it('treats a drink step as bar work in the one glass, not as cooking', () => {
    const prompt = step(drink, 5, 'Garnish with an orange wheel.');
    expect(prompt).toContain('hurricane glass');
    expect(prompt).not.toMatch(/cooking process/i);
    expect(prompt).toMatch(/no other (glass|mug|vessel)/i);
    expect(prompt).toMatch(/umbrella|straw/i); // only to forbid them
  });

  it('does not mention a glass for a plated dish', () => {
    expect(step(food, 1)).not.toMatch(/glass/i);
  });
});

describe('geminiContents', () => {
  it('sends plain text when there is no reference', () => {
    expect(geminiContents('hello')).toBe('hello');
  });

  it('puts the reference image before the text, as inline data', () => {
    const contents = geminiContents('hello', [
      { mimeType: 'image/png', data: 'QUJD' },
    ]);
    expect(contents).toEqual([
      { inlineData: { mimeType: 'image/png', data: 'QUJD' } },
      { text: 'hello' },
    ]);
  });

  it('keeps several references in the order the prompt numbers them', () => {
    const contents = geminiContents('hello', [
      { mimeType: 'image/png', data: 'SEVSTw==' },
      { mimeType: 'image/jpeg', data: 'UE9U' },
    ]);
    expect(contents).toEqual([
      { inlineData: { mimeType: 'image/png', data: 'SEVSTw==' } },
      { inlineData: { mimeType: 'image/jpeg', data: 'UE9U' } },
      { text: 'hello' },
    ]);
  });
});

describe('referenceFilename', () => {
  it('takes the saved file name from a hero URL', () => {
    expect(
      referenceFilename('/api/recipe-manager/images/recipes/1c715270-9a1f.png'),
    ).toBe('1c715270-9a1f.png');
  });

  it.each([
    undefined,
    '',
    '/images/recipes/..%2f..%2fsecret.png',
    '/images/recipes/a.b.png',
    '/images/recipes/hero.jpg',
    '/images/recipes/',
  ])('refuses %p, so a stored URL cannot name another file', (url) => {
    expect(referenceFilename(url)).toBeUndefined();
  });
});

const PAINKILLER = [
  'Fill a glass with ice and set it aside to chill while you get the good stuff ready.',
  "Pour the dark rum, pineapple juice, orange juice and coconut milk into a shaker — give the coconut milk a quick stir first so it's nice and smooth.",
  "Add a handful of ice, lid on, and shake like you're trying to wake up the sun. About 15 seconds, until the shaker is properly frosty.",
  'Strain into your ice-filled glass and admire that golden, sunset colour.',
  "Grate a little nutmeg over the top — it's the cozy, warming finish that makes this drink a Painkiller.",
  'Perch an orange wheel on the rim, kick back somewhere comfy and let the Painkiller live up to its name.',
];

describe('classifyGlassState', () => {
  it('reads the Painkiller: ice, shaker work, then filled from the strain on', () => {
    expect(PAINKILLER.map(classifyGlassState)).toEqual([
      'ice',
      'absent',
      'absent',
      'filled',
      'filled',
      'filled',
    ]);
  });

  it('tells pouring into the shaker from pouring into the glass', () => {
    expect(classifyGlassState('Pour the rum into the shaker.')).toBe('absent');
    expect(classifyGlassState('Pour the rum into the glass.')).toBe('filled');
  });

  it('puts a chilled empty glass at ice only', () => {
    expect(classifyGlassState('Chill a rocks glass with ice.')).toBe('ice');
  });

  it('says nothing about a step it cannot read', () => {
    expect(classifyGlassState('Let it rest for a moment.')).toBeUndefined();
  });
});

describe('resolveGlassStates', () => {
  it('lets a rule beat the model', () => {
    expect(resolveGlassStates(['ice'], ['filled'])).toEqual(['ice']);
  });

  it('uses the model for a step the rules left open', () => {
    expect(
      resolveGlassStates(['absent', undefined], [undefined, 'ice']),
    ).toEqual(['absent', 'ice']);
  });

  it('carries the previous state over when nobody knows', () => {
    expect(resolveGlassStates([undefined, 'ice', undefined])).toEqual([
      'absent',
      'ice',
      'ice',
    ]);
  });

  it('takes the iced glass out of the shot for shaker work, then fills it', () => {
    // The Painkiller as classified: ice, shaker, shaker, then the strain.
    expect(
      resolveGlassStates([
        'ice',
        'absent',
        'absent',
        'filled',
        'filled',
        'filled',
      ]),
    ).toEqual(['ice', 'absent', 'absent', 'filled', 'filled', 'filled']);
  });

  it('lets the model take an iced glass out of the shot too', () => {
    expect(
      resolveGlassStates(['ice', undefined], [undefined, 'absent']),
    ).toEqual(['ice', 'absent']);
  });

  it('never empties a glass that has been filled', () => {
    // Distractor: a step about shaking after the pour is a reading of the
    // text, not the glass being emptied again.
    expect(resolveGlassStates(['filled', 'absent', 'ice'])).toEqual([
      'filled',
      'filled',
      'filled',
    ]);
  });
});

describe('parseGlassStates', () => {
  it('reads a plain or fenced JSON array', () => {
    expect(parseGlassStates('["absent","ice","filled"]', 3)).toEqual([
      'absent',
      'ice',
      'filled',
    ]);
    expect(parseGlassStates('```json\n["ice","filled"]\n```', 2)).toEqual([
      'ice',
      'filled',
    ]);
  });

  it('discards an answer of the wrong length rather than misaligning steps', () => {
    expect(parseGlassStates('["ice"]', 3)).toBeUndefined();
  });

  it('keeps the good entries and drops the unknown words', () => {
    expect(parseGlassStates('["ice","bubbles"]', 2)).toEqual([
      'ice',
      undefined,
    ]);
  });

  it.each(['', 'not json', '{"a":1}', undefined])('survives %p', (raw) => {
    expect(parseGlassStates(raw, 2)).toBeUndefined();
  });
});

describe('glassStatesPrompt', () => {
  it('numbers every step it asks about', () => {
    const prompt = glassStatesPrompt(['Shake.', 'Strain.']);
    expect(prompt).toContain('1. Shake.');
    expect(prompt).toContain('2. Strain.');
    expect(prompt).toMatch(/JSON array/i);
    expect(prompt).toMatch(/absent.*ice.*filled/is);
  });
});

describe('a drink step knows what is in the glass', () => {
  const drink = {
    name: 'Painkiller',
    tags: ['drink', 'cocktail', 'rum'],
    ingredients: names('Dark rum', 'Pineapple juice', 'Coconut milk'),
  };
  const withState = (glassState?: 'absent' | 'ice' | 'filled') =>
    stepImagePrompt(drink, {
      index: 2,
      total: 6,
      text: 'Shake.',
      hasReference: true,
      glassState,
    });

  it('keeps the glass out of the shot before it is used', () => {
    expect(withState('absent')).toMatch(/glass is not in the shot/i);
  });

  it('shows an iced glass as holding only ice', () => {
    expect(withState('ice')).toMatch(/only ice/i);
  });

  it('tells a filled glass to hold the drink from the reference, never empty', () => {
    const prompt = withState('filled');
    expect(prompt).toMatch(/same drink as the reference photograph/i);
    expect(prompt).toMatch(/never empty/i);
  });

  it('states what is in the glass before it talks about matching the reference', () => {
    // Early text carries the most weight, and the reference is what pulls the
    // model towards drawing whatever it saw there.
    const prompt = withState('filled');
    expect(prompt.indexOf('filled with the finished drink')).toBeGreaterThan(
      -1,
    );
    expect(prompt.indexOf('filled with the finished drink')).toBeLessThan(
      prompt.indexOf('Match the attached reference photograph'),
    );
  });

  it('does not point at a reference that is not attached', () => {
    const prompt = stepImagePrompt(drink, {
      index: 4,
      total: 6,
      text: 'Grate nutmeg over the top.',
      hasReference: false,
      glassState: 'filled',
    });
    expect(prompt).not.toMatch(/reference/i);
    expect(prompt).toMatch(/filled with the finished drink/i);
  });

  it('fills the glass only once it is filled', () => {
    expect(withState('filled')).toMatch(/filled with the finished drink/i);
    expect(withState('absent')).not.toMatch(/filled with the finished drink/i);
  });

  it('takes the glass SHAPE from the reference, not its contents', () => {
    expect(withState('absent')).toMatch(/shape and style, not its contents/i);
  });

  it('says nothing about contents when the state is unknown', () => {
    expect(withState(undefined)).not.toMatch(
      /only ice|not in the shot|filled with/i,
    );
  });
});

describe('garnishShown', () => {
  it('shows the garnish only from the step that adds it, and keeps it', () => {
    expect(garnishShown(PAINKILLER)).toEqual([
      false,
      false,
      false,
      false,
      false,
      true,
    ]);
    expect(garnishShown(['Garnish with a lime wheel.', 'Serve.'])).toEqual([
      true,
      true,
    ]);
  });

  it('does not count nutmeg over the top as a garnish step', () => {
    expect(garnishShown(['Grate nutmeg over the top.'])).toEqual([false]);
  });
});

describe('a drink step knows about the garnish', () => {
  const drink = {
    name: 'Painkiller',
    tags: ['drink'],
    ingredients: names('Dark rum'),
  };
  const garnished = (value?: boolean) =>
    stepImagePrompt(drink, {
      index: 1,
      total: 6,
      text: 'Shake.',
      hasReference: true,
      garnished: value,
    });

  it('keeps the garnish off until the step that adds it', () => {
    expect(garnished(false)).toMatch(/no garnish yet/i);
  });

  it('allows it once it has been added', () => {
    expect(garnished(true)).not.toMatch(/no garnish yet/i);
  });

  it('says nothing when it is not known', () => {
    expect(garnished(undefined)).not.toMatch(/garnish yet/i);
  });
});

const BIRRIA = [
  'Melt a knob of butter in a pan over medium heat.',
  'Lay a tortilla in the pan and make sure its underside is coated in butter.',
  'Scatter shredded cheese over it — I use half cheddar, half mild — and give it about a minute to melt.',
  'Cover one half of the tortilla with meat. Not too much, but enough to taste it.',
];

describe('a step knows what the one before it was about', () => {
  const food = {
    name: 'Birria',
    tags: ['mexican', 'beef'],
    ingredients: names('Beef', 'Tortillas'),
  };
  const at = (
    index: number,
    extra: { previousText?: string; scene?: string } = {},
  ) =>
    stepImagePrompt(food, {
      index,
      total: BIRRIA.length,
      text: BIRRIA[index],
      hasReference: true,
      ...extra,
    });

  it('hands over the previous step, as context to read and not to draw', () => {
    const prompt = at(2, { previousText: BIRRIA[1] });
    expect(prompt).toContain('Lay a tortilla in the pan');
    expect(prompt).toMatch(
      /previous step.*context only.*do not (draw|depict)/is,
    );
  });

  it('puts the previous step AFTER this one, so this one is still the subject', () => {
    const prompt = at(2, { previousText: BIRRIA[1] });
    expect(prompt.indexOf('Scatter shredded cheese')).toBeLessThan(
      prompt.indexOf('Lay a tortilla in the pan'),
    );
  });

  it('has no previous step to mention on the first one', () => {
    expect(at(0)).not.toMatch(/previous step/i);
  });

  it('states the scene in plain words when it has one', () => {
    const prompt = at(2, {
      scene: 'Shredded cheese scattered over the buttered tortilla in the pan.',
    });
    expect(prompt).toContain(
      'Shredded cheese scattered over the buttered tortilla',
    );
    expect(prompt).toContain('Scatter shredded cheese over it'); // the original stays
  });

  it('works the same for a drink', () => {
    const prompt = stepImagePrompt(
      { name: 'Painkiller', tags: ['drink'], ingredients: names('Rum') },
      {
        index: 3,
        total: 6,
        text: 'Strain it into the glass.',
        hasReference: true,
        previousText: 'Shake it hard.',
        scene: 'Straining the shaker into the iced glass.',
      },
    );
    expect(prompt).toContain('Shake it hard.');
    expect(prompt).toContain('Straining the shaker into the iced glass.');
  });
});

describe('sceneRewritePrompt', () => {
  it('numbers every step and asks for a JSON array of the same length', () => {
    const prompt = sceneRewritePrompt('Birria', BIRRIA);
    expect(prompt).toContain('3. Scatter shredded cheese over it');
    expect(prompt).toMatch(/JSON array of exactly 4/i);
  });

  it('asks for pronouns to be resolved and the vessel to be named', () => {
    const prompt = sceneRewritePrompt('Birria', BIRRIA);
    expect(prompt).toMatch(/pronoun|"it"/i);
    expect(prompt).toMatch(/pan|pot|vessel/i);
  });

  it('forbids inventing ingredients', () => {
    expect(sceneRewritePrompt('Birria', BIRRIA)).toMatch(
      /do not (add|invent)/i,
    );
  });
});

describe('parseScenes', () => {
  it('reads a plain or fenced array of sentences', () => {
    expect(parseScenes('["a b","c d"]', 2)).toEqual(['a b', 'c d']);
    expect(parseScenes('```json\n["a b","c d"]\n```', 2)).toEqual([
      'a b',
      'c d',
    ]);
  });

  it('discards an answer of the wrong length rather than misaligning steps', () => {
    expect(parseScenes('["only one"]', 3)).toBeUndefined();
  });

  it('keeps the usable entries and drops blanks and non-strings', () => {
    expect(parseScenes('["fine", "", 7, null, "  also fine  "]', 5)).toEqual([
      'fine',
      undefined,
      undefined,
      undefined,
      'also fine',
    ]);
  });

  it('drops an entry that is an essay, not a scene', () => {
    const long = 'x'.repeat(2000);
    expect(parseScenes(JSON.stringify(['ok', long]), 2)).toEqual([
      'ok',
      undefined,
    ]);
  });

  it.each(['', 'not json', '{"a":1}', undefined])('survives %p', (raw) => {
    expect(parseScenes(raw, 2)).toBeUndefined();
  });
});

/** El Carbonara Martino, the recipe whose pot changed in every picture. */
const CARBONARA = [
  'Chop the ginger and garlic.',
  'Cook the fresh fettuccine in a large pot of salted boiling water, then drain.',
  'Heat oil in a wide, deep sauté pot and fry the diced bacon until crisp.',
  'Add the ginger and garlic to the bacon in the same pot. Fry for 30 seconds.',
  'Add the cream cheese to the pot and stir until melted.',
  'Tip everything from the pot into a large serving bowl.',
];
const CARBONARA_PLAN = {
  vessels: [
    { name: 'cutting board', look: 'a pale oak cutting board' },
    { name: 'pasta pot', look: 'a tall stainless steel stockpot' },
    { name: 'sauté pot', look: 'a wide black enamelled cast-iron sauté pot' },
    { name: 'serving bowl', look: 'a large white ceramic bowl' },
  ],
  byStep: [[0], [1], [2], [2], [2], [2, 3]],
};

describe('equipmentPrompt', () => {
  it('numbers every step and asks for exactly one entry per step', () => {
    const prompt = equipmentPrompt('El Carbonara Martino', CARBONARA);
    expect(prompt).toContain('4. Add the ginger and garlic');
    expect(prompt).toMatch(/exactly 6 entries/);
  });

  it('asks for a reused vessel to be one entry, with a fixed look', () => {
    const prompt = equipmentPrompt('El Carbonara Martino', CARBONARA);
    expect(prompt).toMatch(/same pot.*ONE/s);
    expect(prompt).toMatch(/material, colour, size, shape/);
  });
});

describe('parseEquipment', () => {
  const json = (value: unknown) => JSON.stringify(value);

  it('reads a plain or fenced answer', () => {
    const raw = json({
      vessels: CARBONARA_PLAN.vessels,
      steps: CARBONARA_PLAN.byStep,
    });
    expect(parseEquipment(raw, 6)).toEqual(CARBONARA_PLAN);
    expect(parseEquipment('```json\n' + raw + '\n```', 6)).toEqual(
      CARBONARA_PLAN,
    );
  });

  it('discards an answer of the wrong length rather than misaligning steps', () => {
    expect(
      parseEquipment(
        json({ vessels: [{ name: 'a', look: 'b' }], steps: [[0]] }),
        2,
      ),
    ).toBeUndefined();
  });

  it('renumbers around a dropped vessel so no step points at the wrong pot', () => {
    const plan = parseEquipment(
      json({
        vessels: [
          { name: 'pot', look: '' }, // unusable
          { name: 'pan', look: 'a copper pan' },
        ],
        steps: [[0, 1], [1], [7]],
      }),
      3,
    );
    expect(plan).toEqual({
      vessels: [{ name: 'pan', look: 'a copper pan' }],
      byStep: [[0], [0], []],
    });
  });

  it('drops an essay of a look', () => {
    const plan = parseEquipment(
      json({
        vessels: [
          { name: 'pot', look: 'x'.repeat(1000) },
          { name: 'pan', look: 'a pan' },
        ],
        steps: [[0, 1]],
      }),
      1,
    );
    expect(plan?.vessels).toEqual([{ name: 'pan', look: 'a pan' }]);
  });

  it.each(['', 'not json', '[1,2]', '{"vessels":[],"steps":[[]]}', undefined])(
    'survives %p',
    (raw) => {
      expect(parseEquipment(raw, 1)).toBeUndefined();
    },
  );
});

describe('vesselReferenceSteps', () => {
  const all = () => true;

  it('shows the sauté pot from where it was first drawn, in every later step', () => {
    for (const index of [3, 4]) {
      expect(vesselReferenceSteps(CARBONARA_PLAN.byStep, index, all)).toEqual([
        { vessel: 2, step: 2 },
      ]);
    }
  });

  it('does not hand the pasta pot to the sauté steps', () => {
    const steps = vesselReferenceSteps(CARBONARA_PLAN.byStep, 3, all).map(
      (r) => r.step,
    );
    expect(steps).not.toContain(1);
  });

  it('has nothing to show the first time a vessel appears', () => {
    expect(vesselReferenceSteps(CARBONARA_PLAN.byStep, 2, all)).toEqual([]);
    // the serving bowl is new in the last step; the pot is not
    expect(vesselReferenceSteps(CARBONARA_PLAN.byStep, 5, all)).toEqual([
      { vessel: 2, step: 2 },
    ]);
  });

  it('skips a step whose image failed and uses the next one that drew the pot', () => {
    expect(
      vesselReferenceSteps(CARBONARA_PLAN.byStep, 4, (step) => step !== 2),
    ).toEqual([{ vessel: 2, step: 3 }]);
  });

  it('attaches at most three earlier pictures', () => {
    const byStep = [
      [0, 1, 2, 3, 4],
      [0, 1, 2, 3, 4],
    ];
    expect(vesselReferenceSteps(byStep, 1, all)).toHaveLength(3);
  });
});

describe('a food step names its cookware and the picture that shows it', () => {
  const food = {
    name: 'El Carbonara Martino',
    tags: ['italian', 'pasta'],
    ingredients: names('Bacon', 'Fettuccine'),
  };
  const pot = CARBONARA_PLAN.vessels[2];
  const at = (index: number, hasReference: boolean, withRef: boolean) =>
    stepImagePrompt(food, {
      index,
      total: CARBONARA.length,
      text: CARBONARA[index],
      hasReference,
      vessels: [pot],
      vesselReferences: withRef ? [{ vessel: pot, step: 2 }] : [],
    });

  it('describes the pot with the same words in every step that uses it', () => {
    for (const index of [2, 3, 4]) {
      expect(at(index, true, index > 2)).toContain(
        'the sauté pot (a wide black enamelled cast-iron sauté pot)',
      );
    }
  });

  it('numbers the pot picture after the hero, matching the attachment order', () => {
    expect(at(3, true, true)).toMatch(
      /Attached image 2 shows the sauté pot in step 3: draw that exact same sauté pot/,
    );
    expect(at(3, false, true)).toMatch(/Attached image 1 shows the sauté pot/);
  });

  it('tells the model to keep the pot but not to copy the old picture', () => {
    expect(at(3, true, true)).toMatch(/holding what it holds now/);
    expect(at(3, true, true)).toMatch(/do not copy the rest of that picture/);
  });

  it('points at no earlier picture the first time the pot appears', () => {
    expect(at(2, true, false)).not.toMatch(/Attached image/);
  });

  it('no longer claims the hero shows the cookware', () => {
    expect(at(3, true, true)).not.toMatch(/same cookware/);
  });

  it('falls back to the general rule when there is no equipment plan', () => {
    const prompt = stepImagePrompt(food, {
      index: 1,
      total: 6,
      text: CARBONARA[1],
      hasReference: true,
    });
    expect(prompt).toMatch(/one pot or pan per cooking stage/);
  });
});

describe('finalImageData', () => {
  it('skips draft images the model marked as thoughts and keeps the last real one', () => {
    expect(
      finalImageData([
        { thought: true, inlineData: { data: 'draft' } },
        { inlineData: { data: 'final' } },
      ]),
    ).toBe('final');
  });

  it('is undefined when only thoughts or text came back', () => {
    expect(finalImageData([{ thought: true, inlineData: { data: 'd' } }])).toBe(
      undefined,
    );
    expect(finalImageData([{}])).toBeUndefined();
    expect(finalImageData(undefined)).toBeUndefined();
  });
});

describe('imageMimeType', () => {
  it('reads the type from the bytes, not the file name', () => {
    expect(imageMimeType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0]))).toBe(
      'image/png',
    );
    expect(imageMimeType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe(
      'image/jpeg',
    );
    expect(imageMimeType(Buffer.from('RIFF\0\0\0\0WEBPVP8 '))).toBe(
      'image/webp',
    );
  });
});
