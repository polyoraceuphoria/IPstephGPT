const STOP_WORDS = new Set(`a an and are as at be been being by can comprising could each for from had has have having how in into is it its may of on one or said shall should so such than that the their them then there these they this those through to upon use using was were what when where which who will with would`.split(' '))

const QUALIFIERS = [
  'at least', 'at most', 'greater than', 'less than', 'no more than', 'no less than',
  'exactly', 'only', 'without', 'before', 'after', 'within',
]

const NEGATION = /\b(?:never|cannot|does not|do not|is not|are not|must not|without|fails to)\b/i
const CONTINGENT = /\b(?:optional|planned|proposed|future release|may support|could support)\b/i
const MAX_LIMITATIONS = 40
const MAX_QUERY_TERMS = 100

function cleanText(value, maxLength = 24_000) {
  return typeof value === 'string' ? value.slice(0, maxLength).trim() : ''
}

function normalizeTerm(term) {
  if (term.length > 4 && term.endsWith('ies')) return `${term.slice(0, -3)}y`
  if (term.length > 4 && /(?:sses|ches|shes|xes|zes)$/.test(term)) return term.slice(0, -2)
  if (term.length > 3 && term.endsWith('s') && !/(?:ss|us|is)$/.test(term)) return term.slice(0, -1)
  return term
}

function terms(text) {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+(?:\.\d+)?/gu) ?? []
  return words.filter((word) => !STOP_WORDS.has(word)).map(normalizeTerm)
}

function phraseText(text) {
  return ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `
}

function unique(values) {
  return [...new Set(values)]
}

function termWeight(term) {
  if (/\d/.test(term)) return 2
  return term.length >= 8 ? 1.3 : 1
}

function normalizeRecords(input) {
  const records = []
  const seen = new Set()
  for (const item of Array.isArray(input) ? input.slice(0, 60) : []) {
    if (!item) continue
    const record = typeof item === 'string' ? { text: item } : item
    const title = cleanText(record.title, 300)
    const url = cleanText(record.url, 2048)
    const details = cleanText(record.text) || cleanText(record.description) || cleanText(record.snippet) || cleanText(record.excerpt)
    const identity = [url, details || title].join('\n')
    if ((!details && !title) || seen.has(identity)) continue
    seen.add(identity)
    records.push({
      title: title || `Evidence ${records.length + 1}`,
      url,
      source: cleanText(record.source, 150) || cleanText(record.provider, 150) || 'Supplied evidence',
      text: details || title,
      titleOnly: !details,
      passages: makePassages(details || title),
    })
  }
  return records
}

function makePassages(text) {
  const sections = text.split(/\n+|(?<=[.!?;])\s+(?=[\p{Lu}\d])/u).filter(Boolean)
  const passages = []
  for (const [index, section] of sections.entries()) {
    if (section.length <= 380) {
      passages.push(section)
      const nextSection = sections[index + 1]
      if (nextSection && section.length + nextSection.length <= 380) passages.push(`${section} ${nextSection}`)
      continue
    }
    const words = section.match(/\S+/g) ?? []
    for (let offset = 0; offset < words.length; offset += 35) {
      passages.push(words.slice(offset, offset + 55).join(' ').slice(0, 520))
    }
  }
  return passages.map((excerpt) => {
    const sequence = terms(excerpt)
    return {
      excerpt,
      termSet: new Set(sequence),
      joined: ` ${sequence.join(' ')} `,
      phrases: phraseText(excerpt),
      negated: NEGATION.test(excerpt),
      contingent: CONTINGENT.test(excerpt),
    }
  })
}

function makeQuery(text) {
  const allTerms = terms(text)
  const sequence = allTerms.slice(0, MAX_QUERY_TERMS)
  const keywords = unique(sequence)
  const bigrams = sequence.slice(1).map((term, index) => `${sequence[index]} ${term}`)
  const phrases = phraseText(text)
  return {
    keywords,
    weight: keywords.reduce((total, term) => total + termWeight(term), 0),
    bigrams: unique(bigrams),
    qualifiers: QUALIFIERS.filter((qualifier) => phrases.includes(` ${qualifier} `)),
    negated: NEGATION.test(text),
    truncated: allTerms.length > sequence.length,
  }
}

function matchPassage(query, passage, strict) {
  const matchedTerms = query.keywords.filter((term) => passage.termSet.has(term))
  if (!matchedTerms.length) return { excerpt: passage.excerpt, score: 0, lexicalScore: 0, matchedTerms, missingTerms: query.keywords, flags: [] }

  const missingTerms = query.keywords.filter((term) => !passage.termSet.has(term))
  const coverage = matchedTerms.reduce((total, term) => total + termWeight(term), 0) / query.weight
  const adjacency = query.bigrams.length
    ? query.bigrams.filter((pair) => passage.joined.includes(` ${pair} `)).length / query.bigrams.length
    : coverage
  const flags = []

  if (strict) {
    const qualifiers = query.qualifiers.filter((qualifier) => !passage.phrases.includes(` ${qualifier} `))
    if (qualifiers.length) flags.push(`Check qualifiers: ${qualifiers.join(', ')}.`)
    if (missingTerms.some((term) => /\d/.test(term))) flags.push('Check numerical requirements.')
    if (query.negated !== passage.negated) flags.push('Check the direction of the statement.')
    if (passage.contingent) flags.push('Confirm that the feature is implemented and applies to this product version.')
    if (query.truncated) flags.push('Split this long limitation into shorter passages for full textual comparison.')
  }

  const lexicalScore = Math.round(100 * (0.76 * coverage + 0.24 * adjacency))
  const score = Math.min(flags.length ? 69 : 100, lexicalScore)
  return { excerpt: passage.excerpt, score, lexicalScore, matchedTerms, missingTerms, flags }
}

function rankRecords(records, query, strict = false) {
  return records.map(({ text, titleOnly, passages, ...record }) => {
    const best = passages.reduce((top, passage) => {
      const match = matchPassage(query, passage, strict)
      return !top || match.score > top.score || (match.score === top.score && match.lexicalScore > top.lexicalScore) ? match : top
    }, null)

    return {
      ...record,
      excerpt: best?.excerpt ?? text.slice(0, 380),
      score: Math.min(titleOnly ? 45 : 100, best?.score ?? 0),
      matchedTerms: best?.matchedTerms ?? [],
      missingTerms: best?.missingTerms ?? query.keywords,
      flags: titleOnly ? ['The title is the only supplied text.'] : best?.flags ?? [],
    }
  }).sort((a, b) => b.score - a.score)
}

function splitLimitations(claimText) {
  return unique(claimText.split(/;\s*|\r?\n+/)
    .map((part) => part.trim().replace(/^(?:[-•]\s+|\d+[.)]\s+)/u, ''))
    .filter((part) => terms(part).length > 0))
}

export function analyzeOverlap({ claimText = '', evidence = [], patentNumber = '', productName = '' } = {}) {
  const limitations = splitLimitations(cleanText(claimText))
  const records = normalizeRecords(evidence)
  const findings = limitations.slice(0, MAX_LIMITATIONS).map((text) => {
    const query = makeQuery(text)
    const hits = rankRecords(records, query, true).filter((record) => record.score >= 20).slice(0, 3)
    const best = hits[0]
    const score = best?.score ?? 0
    const supported = score >= 82 && best.missingTerms.length === 0 && best.flags.length === 0
    return { text, score, status: supported ? 'supported' : best ? 'partial' : 'unmapped', evidence: hits }
  })

  const limitationCount = findings.length
  const matchedCount = findings.filter(({ status }) => status === 'supported').length
  const partialCount = findings.filter(({ status }) => status === 'partial').length
  const gapCount = limitationCount - matchedCount - partialCount
  const score = limitationCount ? Math.round(findings.reduce((total, finding) => total + finding.score, 0) / limitationCount) : 0
  const omittedCount = limitations.length - limitationCount
  const target = cleanText(productName, 200) || 'the product under review'
  const reference = cleanText(patentNumber, 100) || 'the supplied claim'
  const status = matchedCount && matchedCount === limitationCount && !omittedCount ? 'review' : matchedCount || partialCount ? 'incomplete' : 'unmapped'
  const scope = omittedCount ? ` ${omittedCount} further limitations need a separate chart.` : ''

  const summary = limitationCount
    ? `For ${target}, excerpts map closely to ${matchedCount} of ${limitationCount} limitations in ${reference}. ${partialCount} have partial textual support and ${gapCount} lack a mapped excerpt.${scope}`
    : 'Add claim language to begin mapping individual limitations to the supplied evidence.'

  return {
    score, status, summary, limitationCount, matchedCount, partialCount, gapCount, omittedCount, findings,
    nextSteps: [
      'Confirm the claim text, claim dependencies, jurisdiction, and current legal status against the patent record.',
      'Gather dated documentation, implementation details, or reproducible observations for each partial and unmapped limitation.',
      'Verify that mapped passages describe the same product version and implementation, then have patent counsel review claim meaning and the evidence chart.',
    ],
    methodology: 'The score averages the strongest excerpt per limitation using weighted term coverage and adjacent terms. Missing qualifiers, numbers, potential negation, and contingent features reduce an excerpt’s score. Mapping reflects textual evidence that can be reviewed in context.',
  }
}

function sourceCount(records) {
  return new Set(records.map(({ source, url }) => {
    try {
      return new URL(url).hostname.replace(/^www\./, '') || source
    } catch {
      return source
    }
  })).size
}

function searchQueries(query, industry) {
  const keywordPool = query.keywords.filter((term) => term.length >= 4)
  const core = keywordPool.slice(0, 5).join(' ')
  const alternative = unique([...keywordPool.slice(4, 9), ...keywordPool.slice(0, 3)]).slice(0, 6).join(' ')
  if (!core) return []
  return unique([
    `${core} patent claims`,
    `${alternative} technical paper implementation`,
    `${core} open source benchmark`,
    `${cleanText(industry, 80)} ${core} product requirements`.trim(),
  ])
}

export function analyzeWhitespace({ idea = '', signals = [], priorArt = [], industry = '' } = {}) {
  const concept = cleanText(idea)
  const query = makeQuery(concept)
  const marketRecords = normalizeRecords(signals)
  const artRecords = normalizeRecords(priorArt)
  const rankedSignals = rankRecords(marketRecords, query)
  const rankedArt = rankRecords(artRecords, query)
  const relevantSignals = rankedSignals.filter(({ score }) => score >= 22)
  const marketSources = sourceCount(relevantSignals)
  const artSources = sourceCount(artRecords)
  const artProximity = rankedArt[0]?.score ?? 0
  const demand = Math.min(100, Math.round(relevantSignals.slice(0, 6).reduce((total, signal) => total + 10 + signal.score / 11, 0) + marketSources * 8))
  const separation = artRecords.length ? Math.min(100 - artProximity, 40 + artRecords.length * 10 + artSources * 5) : 0
  const specificity = Math.min(100, query.keywords.length * 5 + (concept.length >= 120 ? 10 : 0))
  const breadth = Math.min(100, (marketSources + artSources) * 14 + Math.min(12, relevantSignals.length + artRecords.length) * 3)
  const dimensions = [
    { label: 'Market evidence', score: demand, description: `${relevantSignals.length} supplied market signals share enough terminology to review across ${marketSources} source groups.` },
    { label: 'Prior-art separation', score: separation, description: artRecords.length ? `The nearest supplied prior-art excerpt has ${artProximity}% lexical overlap. Separation is capped by the size and breadth of the supplied set.` : 'Prior-art separation requires source material to compare.' },
    { label: 'Concept specificity', score: specificity, description: `${query.keywords.length} distinct search terms were extracted from the idea for initial investigation.` },
    { label: 'Source coverage', score: breadth, description: `Coverage reflects ${marketSources} relevant market and ${artSources} prior-art source groups.` },
  ]

  const coverageCap = artRecords.length === 0 || relevantSignals.length === 0 ? 35 : artRecords.length < 3 ? 58 : artSources < 2 ? 74 : 100
  const score = query.keywords.length ? Math.min(coverageCap, Math.round(demand * 0.31 + separation * 0.34 + specificity * 0.2 + breadth * 0.15)) : 0
  const status = artRecords.length >= 3 && relevantSignals.length >= 2 ? 'review' : artRecords.length || relevantSignals.length ? 'exploratory' : 'sparse'
  const summary = query.keywords.length
    ? `${relevantSignals.length} market signals and ${artRecords.length} prior-art records informed this research priority. ${artRecords.length ? `The closest supplied prior-art excerpt shares ${artProximity}% of the weighted search signal.` : 'Prior-art coverage is pending.'}`
    : 'Describe a proposed invention to identify technical search terms and start a research brief.'

  const closest = rankedArt[0]?.score ? rankedArt[0] : null
  const missingTerms = closest?.missingTerms.slice(0, 5) ?? []
  const technicalDirections = [
    'Describe the mechanism as a sequence of components or steps with inputs, outputs, and constraints.',
    missingTerms.length
      ? `Investigate whether ${missingTerms.join(', ')} represent technical differences from the closest supplied reference.`
      : 'Compare specific mechanisms and system boundaries against the closest references.',
    'Record alternative implementations and define a measurable technical improvement over a specific baseline.',
  ]

  return {
    score, status, summary, dimensions, signals: rankedSignals.slice(0, 12), priorArt: rankedArt.slice(0, 12),
    queries: searchQueries(query, industry),
    brief: {
      concept,
      industry: cleanText(industry, 100) || 'Cross-industry',
      technicalDirections,
      validationSteps: [
        'Run mechanism and classification searches across patent publications, papers, standards, and dated public implementations.',
        'Document the closest reference, the mechanism it discloses, and the technical feature or combination that needs verification.',
        'Capture prototype results, invention dates, contributors, and public disclosures for a confidential patent counsel review.',
      ],
    },
    methodology: 'The research priority weights market evidence, lexical distance from supplied prior art, concept specificity, and source diversity. Sparse source coverage caps the score. Scores describe the material supplied for this analysis.',
  }
}
