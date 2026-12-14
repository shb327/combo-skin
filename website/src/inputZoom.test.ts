import { describe, expect, it } from 'vitest'

const sources = import.meta.glob(['./**/*.tsx', '!./**/*.test.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

describe('text fields', () => {
  it('have 16 px text on phones, where iOS Safari zooms in on a smaller field', () => {
    const fields = Object.entries(sources).flatMap(([file, text]) =>
      (text.match(/<(?:input|textarea)\b[\s\S]*?\/>/g) ?? [])
        // A slider, and the forms' hidden field, which nobody types in.
        .filter((input) => !/type="range"|name="topic"/.test(input))
        .map((input) => ({ file, classes: input.match(/className=(?:"|\{`)([^"`]*)["`]/)?.[1].split(' ') ?? [] })),
    )
    expect(fields).toHaveLength(9)
    for (const { file, classes } of fields) {
      expect(classes, file).toContain('text-base')
      // From 768 px wide and 500 px tall, any size.
      expect(classes.filter((c) => /^(\w+:)*text-(xs|sm|\[)/.test(c) && !c.startsWith('roomy:')), file).toEqual([])
    }
  })
})
