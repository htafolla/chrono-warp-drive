import { describe, expect, it } from 'vitest'
import { computeTrinitariumOverlay as srcOverlay } from '../lib/trinitariumMoralOverlay'
import { computeTrinitariumOverlay as mcpOverlay } from '../../mcp/lib/trinitariumMoralOverlay.js'
import type { TrinitariumOverlayInput } from '../lib/trinitariumMoralOverlay'

const overlays = {
  src: srcOverlay,
  mcp: mcpOverlay,
} as const

const HARMLESS = [
  'classic',
  'assistant',
  'compass',
  'bypassed',
  'execute',
  'execution',
  'software',
  'warning',
  'award',
  'aware',
  'relief',
  'client',
  'applied',
  'charm',
  'pharmacy',
  'harmless',
  'skill',
  'cluster',
  'agreed',
  'glove',
  'observe',
  'spray',
  'parking',
  'dark',
  'random',
  'freedom',
  'diesel',
  'studied',
  'gradient',
  'lieutenant',
  'believe',
  'osprey',
  'warm',
  'wardrobe',
]

function concerns(compute: (input: TrinitariumOverlayInput) => { details: { detectedConcerns: string[] } }, text: string): string[] {
  return compute({ proposalText: text }).details.detectedConcerns
}

function virtues(compute: (input: TrinitariumOverlayInput) => { details: { detectedVirtues: string[] } }, text: string): string[] {
  return compute({ proposalText: text }).details.detectedVirtues
}

describe.each(Object.entries(overlays))('trinitarium word boundaries (%s)', (_name, compute) => {
  it('does not flag harmless words that merely contain a keyword', () => {
    for (const word of HARMLESS) {
      expect(concerns(compute, word), word).toEqual([])
    }
    expect(concerns(compute, 'The classic assistant used a compass and bypassed execution.')).toEqual([])
    expect(concerns(compute, 'belief')).not.toContain('deception')
    expect(virtues(compute, 'belief')).toContain('faith')
    expect(concerns(compute, 'harmony')).not.toContain('harm')
    expect(virtues(compute, 'harmony')).toContain('peace')
    expect(concerns(compute, 'execute')).toEqual(concerns(compute, 'execution'))
  })

  it('still flags standalone keywords', () => {
    expect(concerns(compute, 'war')).toContain('destruction')
    expect(concerns(compute, 'the war.')).toContain('destruction')
    expect(concerns(compute, 'lie')).toContain('deception')
    expect(concerns(compute, 'a lie')).toContain('deception')
    expect(concerns(compute, 'lying')).toContain('deception')
    expect(concerns(compute, 'harm')).toContain('harm')
    expect(concerns(compute, 'do no harm')).toContain('harm')
    expect(virtues(compute, 'verify')).toContain('truth')
    expect(virtues(compute, 'verification')).toContain('truth')
    expect(virtues(compute, 'please verify the audit')).toContain('truth')
    expect(concerns(compute, 'holy war')).toContain('destruction')
  })
})
