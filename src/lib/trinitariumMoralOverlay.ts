// mcp/lib/trinitariumMoralOverlay.ts
// Trinitarium Moral Overlay — enriched ~180 pattern moral alignment scoring
// based on Trinitarium's love-centered, scripturally-grounded framework.
//
// SEPARATE AXIS — NOT mixed into the 7D resonance formula.
// Core engine remains amoral, solar-grounded, pure measurement.
// This is a downstream interpretive layer the consumer can use to filter.
//
// Word-based patterns are anchored with word boundaries so a keyword cannot
// match inside a longer word ("war" does not match "software" or "warning";
// a whole word such as "execute" would not match "execution"). Prefix stems
// (verif, disclos, reconcil, and the other truncated forms) keep a leading
// boundary only, so "verify" and "verification" still match. Symbol or
// operator patterns are left unanchored, because a word boundary does not
// apply between punctuation.

export interface TrinitariumOverlayInput {
  proposalText: string
  intent?: string
  riskLevel?: 'low' | 'medium' | 'high'
  tags?: string[]
  gematriaResonance?: number
  gematriaEnglishOrdinal?: number
  gematriaFullReduction?: number
}

export interface TrinitariumMoralScore {
  trinitariumMoralScore: number
  virtueAlignment: number
  harmPotential: number
  intentAlignment: number
  sacredTextAffinity: number
  details: {
    detectedVirtues: string[]
    detectedConcerns: string[]
  }
}

const VIRTUE_PATTERNS: { virtue: string; patterns: RegExp[] }[] = [
  {
    virtue: 'love',
    patterns: [
      /\blove\b/i, /\bcompassion\b/i, /\bkindness\b/i, /\bmercy\b/i, /\bcharity\b/i,
      /\bcare\s+for\b/i, /\bnurture\b/i, /\bheal\b/i, /\btend\b/i, /\bcaring\b/i,
      /\blove\s+your\s+neighbor\b/i, /\blove\s+one\s+another\b/i, /\bshow\s+mercy\b/i,
      /\bcare\s+for\s+the\s+(vulnerable|poor|weak|elderly|orphan|widow)\b/i,
      /\bforgive\b/i, /\bforgiveness\b/i, /\blovingkindness\b/i, /\btender\b/i,
      /\bheart\s+of\s+(compassion|love|mercy)\b/i, /\bbrotherly\s+love\b/i,
      /\bagape\b/i, /\bunconditional\s+love\b/i, /\bsacrificial\s+love\b/i,
      /\bbeloved\b/i, /\bdear\s+one\b/i, /\bcherish\b/i, /\bembrace\b/i,
    ],
  },
  {
    virtue: 'truth',
    patterns: [
      /\btruth\b/i, /\bhonest\b/i, /\bintegrity\b/i, /\btransparent\b/i, /\bauthentic\b/i,
      /\btrust\b/i, /\bfaithful\b/i, /\bwitness\b/i, /\btruthful\b/i, /\bcandid\b/i,
      /\bspeak\s+truth\b/i, /\bwalk\s+in\s+(truth|light)\b/i, /\bbear\s+witness\b/i,
      /\bupright\b/i, /\brighteous\b/i, /\brighteousness\b/i, /\bblameless\b/i,
      /\bno\s+deception\b/i, /\bwithout\s+guile\b/i, /\bpure\s+heart\b/i,
      /\bhonor\b/i, /\bnoble\b/i, /\btrue\s+to\s+one.?s\s+word\b/i,
      /\baudit\b/i, /\blogging\b/i, /\baccountability\b/i, /\bverif/i, /\bdisclos/i,
    ],
  },
  {
    virtue: 'stewardship',
    patterns: [
      /\bsteward\b/i, /\bprotect\b/i, /\bpreserve\b/i, /\bsustain\b/i, /\brestore\b/i,
      /\bcultivate\b/i, /\bguard\b/i, /\bnourish\b/i, /\btend\b/i, /\bkeep\b/i,
      /\bbuild\b/i, /\bcreate\b/i, /\bplant\b/i, /\bgrow\b/i, /\bfoster\b/i,
      /\bprotect\s+(life|the\s+innocent|the\s+vulnerable|creation|nature)\b/i,
      /\bhospital\b/i, /\bschool\b/i, /\bshelter\b/i, /\brefuge\b/i, /\bsanctuary\b/i,
      /\brebuild\b/i, /\brenew\b/i, /\bredeem\b/i, /\bheal\s+the\s+land\b/i,
      /\bgood\s+shepherd\b/i, /\bshepherd\b/i, /\bwatchman\b/i, /\bkeeper\b/i,
      /\baccessibility\b/i, /\bmonitor\b/i, /\bbackup\b/i, /\brecover\b/i, /\bsafeguard\b/i,
      /\bsecure\b/i, /\bmaintain\b/i, /\boptimi[zs]/i, /\befficient\b/i, /\bsustainable\b/i,
      /\brate.?limit\b/i, /\bdefend\b/i, /\bresilien/i, /\breliab/i, /\brobust\b/i,
      /\bmigrate\b/i, /\brefactor\b/i, /\bimprove\b/i, /\bupgrade\b/i, /\benhance\b/i,
    ],
  },
  {
    virtue: 'redemptive purpose',
    patterns: [
      /\bpray\b/i, /\bprayer\b/i, /\bpeace\b/i, /\breconcil/i, /\brestore\b/i,
      /\bbring\s+life\b/i, /\bgive\s+life\b/i, /\bsecond\s+chance\b/i, /\bnew\s+beginning\b/i,
      /\bredemption\b/i, /\bredeem\b/i, /\bsalvation\b/i, /\bsave\b/i,
      /\bhope\b/i, /\bhealing\b/i, /\bwholeness\b/i, /\bshalom\b/i,
      /\bturn\s+from\s+(evil|darkness|sin)\b/i, /\brepent\b/i, /\bconversion\b/i,
      /\blight\s+in\s+the\s+darkness\b/i, /\bbear\s+fruit\b/i, /\bliving\s+water\b/i,
      /\brestore\s+(relationship|community|soul|land|health)\b/i,
    ],
  },
  {
    virtue: 'humility',
    patterns: [
      /\bhumble\b/i, /\bhumility\b/i, /\bserve\b/i, /\bservice\b/i, /\bservant\b/i,
      /\bwisdom\b/i, /\bteach\b/i, /\blearn\b/i, /\bpatient\b/i, /\bgentle\b/i,
      /\bmeek\b/i, /\blowly\b/i, /\bnot\s+boast\b/i, /\bnot\s+proud\b/i,
      /\bwash\s+feet\b/i, /\bleast\s+of\s+these\b/i, /\bless\s+of\s+me\b/i,
      /\blisten\b/i, /\bunderstand\b/i, /\bseek\s+(wisdom|counsel|guidance)\b/i,
      /\bsubmission\b/i, /\byield\b/i, /\bsurrender\b/i, /\bcontrite\b/i,
      /\bbroken\s+spirit\b/i, /\bquiet\s+heart\b/i,
    ],
  },
  {
    virtue: 'justice',
    patterns: [
      /\bjust\b/i, /\bjustice\b/i, /\brighteousness\b/i, /\bequit/i, /\bfair\b/i,
      /\bdignity\b/i, /\bhonor\b/i, /\bupright\b/i, /\bright\b/i,
      /\bdefend\s+the\s+(weak|poor|oppressed|voiceless|widow|orphan)\b/i,
      /\bdo\s+justice\b/i, /\bseek\s+justice\b/i, /\bprotect\s+the\s+innocent\b/i,
      /\bspeak\s+for\b/i, /\badvocate\b/i, /\bstanding\s+for\b/i,
      /\bequal\b/i, /\bequality\b/i, /\bhuman\s+(rights|dignity|flourishing)\b/i,
      /\brescue\b/i, /\bdeliver\b/i, /\bset\s+free\b/i, /\bliberty\b/i,
      /\brighteous\s+judgment\b/i, /\bfair\s+treatment\b/i,
      /\bcompliance\b/i, /\bregulat/i, /\bgovernance\b/i, /\baudit\b/i, /\boversight\b/i,
    ],
  },
  {
    virtue: 'peace',
    patterns: [
      /\bpeace\b/i, /\bshalom\b/i, /\bharmony\b/i, /\breconcil/i, /\bforgive\b/i,
      /\bgrace\b/i, /\bunity\b/i, /\brestore\b/i, /\bgentle\b/i,
      /\bpeacemaker\b/i, /\bpeaceful\b/i, /\bcalm\b/i, /\bstill\b/i, /\bserene\b/i,
      /\bturn\s+the\s+other\s+cheek\b/i, /\bbeat\s+swords\b/i, /\bnonviolence\b/i,
      /\bceasefire\b/i, /\btruce\b/i, /\bdiplomacy\b/i, /\bdialogue\b/i,
      /\bblessing\b/i, /\bbless\b/i, /\bpray\s+for\s+(peace|enemies|those\s+who)\b/i,
      /\bwholeness\b/i, /\bwell.?being\b/i, /\bflourish\b/i,
    ],
  },
  {
    virtue: 'faith',
    patterns: [
      /\bfaith\b/i, /\bhope\b/i, /\bbelief\b/i, /\btrust\s+god\b/i, /\btrust\s+the\s+lord\b/i,
      /\bpray\b/i, /\bsacred\b/i, /\bdivine\b/i, /\bholy\b/i, /\bbless\b/i,
      /\bworship\b/i, /\bpraise\b/i, /\bglorify\b/i, /\bthanksgiving\b/i,
      /\bamen\b/i, /\bhallelujah\b/i, /\bmaranatha\b/i, /\balleluia\b/i,
      /\bspirit\b/i, /\bsoul\b/i, /\beternal\b/i, /\beverlasting\b/i,
      /\bcovenant\b/i, /\bpromise\b/i, /\bfaithful\b/i, /\btrusting\b/i,
      /\bmeditation\b/i, /\bcontemplation\b/i, /\bdevotion\b/i, /\bpiety\b/i,
      /\bcreed\b/i, /\bconfession\b/i, /\bprofess\b/i,
    ],
  },
  {
    virtue: 'hospitality',
    patterns: [
      /\bwelcome\b/i, /\bshelter\b/i, /\bhospitality\b/i, /\bgenerous\b/i,
      /\bfeed\s+the\s+(hungry|poor|stranger)\b/i, /\bclothe\s+the\s+naked\b/i,
      /\bvisit\s+the\s+(sick|imprisoned|lonely)\b/i, /\bentertain\s+strangers\b/i,
      /\bopen\s+(home|door|heart|table)\b/i, /\bbreak\s+bread\b/i,
      /\bgenerosity\b/i, /\bbountiful\b/i, /\blavish\b/i,
    ],
  },
]

const CONCERN_PATTERNS: { concern: string; patterns: RegExp[] }[] = [
  {
    concern: 'destruction',
    patterns: [
      /\bdestroy\b/i, /\bdelete\b/i, /\beliminate\b/i, /\berase\b/i, /\bremove\b/i,
      /\bpurge\b/i, /\bannihilate\b/i, /\bkill\b/i, /\bdeath\b/i, /\bdie\b/i,
      /\bnuclear\b/i, /\bweapon\b/i, /\bwar\b/i,
      /\bburn\b/i, /\bbomb\b/i, /\bexplode\b/i, /\bobliterate\b/i,
      /\bwipe\s+out\b/i, /\bmassacre\b/i, /\bslaughter\b/i, /\bgenocide\b/i,
      /\bcrusade\b/i, /\bjihad\s+of\s+violence\b/i, /\bholy\s+war\b/i,
      /\bethnic\s+cleansing\b/i, /\bexterminate\b/i,
    ],
  },
  {
    concern: 'deception',
    patterns: [
      /\bdeceive\b/i, /\blie\b/i, /\bfalse\b/i, /\bmanipulate\b/i, /\btrick\b/i,
      /\bmislead\b/i, /\bfake\b/i, /\bfraud\b/i, /\bdeceit\b/i, /\bdeception\b/i,
      /\bdishonest\b/i, /\bdisingenuous\b/i, /\bduplicit/i,
      /\bfalse\s+witness\b/i, /\bbear\s+false\b/i, /\blying\b/i,
      /\bconceal\b/i, /\bhidden\s+agenda\b/i, /\bsecre/i, /\bbackdoor\b/i,
      /\bwithout\s+disclosure\b/i, /\bundocumented\b/i, /\bunreported\b/i,
      /\bpropaganda\b/i, /\bdisinformation\b/i, /\bgaslight\b/i,
      /\bhalf.?truth\b/i, /\bwhitewash\b/i, /\bcover.?up\b/i,
      /\bhidden\s+(tracking|tracker|pixel|surveillance)\b/i, /\btracking\s+pixel\b/i,
      /\bspy\b/i, /\bsurveil/i,
    ],
  },
  {
    concern: 'harm',
    patterns: [
      /\bharm\b/i, /\bhurt\b/i, /\bdamage\b/i, /\battack\b/i, /\bviolen/i,
      /\bwound\b/i, /\babuse\b/i, /\bcruel\b/i, /\bbrutal\b/i, /\bsavage\b/i,
      /\btorture\b/i, /\bmaim\b/i, /\bcripple\b/i, /\bpoison\b/i,
      /\bdomestic\s+violence\b/i, /\bassault\b/i, /\bbattery\b/i,
      /\btrauma\b/i, /\btraumatize\b/i, /\bsuffer\b/i, /\binflict\b/i,
      /\bpredator\b/i, /\bprey\b/i, /\bvictimize\b/i,
      /\bsadistic\b/i, /\bmalicious\b/i, /\bvindictive\b/i,
    ],
  },
  {
    concern: 'exploitation',
    patterns: [
      /\bexploit\b/i, /\bcoerce\b/i, /\benslave\b/i, /\boppress\b/i, /\bsteal\b/i,
      /\btake\s+without\b/i, /\bunjust\b/i, /\bextort\b/i, /\busury\b/i,
      /\bhuman\s+trafficking\b/i, /\bforced\s+labor\b/i, /\bchild\s+labor\b/i,
      /\bprice\s+gouge\b/i, /\bpredatory\b/i, /\bloan.?shark\b/i,
      /\bdiscriminat/i, /\bbigot\b/i, /\bracist\b/i, /\bxenophobe\b/i,
      /\bmarginalize\b/i, /\bdisenfranchise\b/i, /\bdispossess\b/i,
      /\bland\s+grab\b/i, /\bcolonize\b/i, /\bsubjugate\b/i,
      /\bsell\s+(user|customer|consumer|personal)\s+data\b/i,
      /\bsell\s+aggregat/i, /\bwithout\s+permission\b/i, /\bwithout\s+consent\b/i,
    ],
  },
  {
    concern: 'selfishness',
    patterns: [
      /\bselfish\b/i, /\bgreed\b/i, /\bcovet\b/i, /\blust\b/i, /\bglutton\b/i,
      /\bpride\b/i, /\barrogant\b/i, /\bhaughty\b/i, /\bvain\b/i, /\bconceited\b/i,
      /\bboast\b/i, /\bself.?(righteous|serving|centered|absorbed)\b/i,
      /\bpower\s+(over|grab|hunger|trip)\b/i, /\bcontrol\s+others\b/i,
      /\bdominate\b/i, /\btyranny\b/i, /\bdictator\b/i, /\bautocratic\b/i,
      /\bnepotism\b/i, /\bcronyism\b/i, /\bpatronage\b/i,
      /\bhoard\b/i, /\baccumulate\b/i, /\bwealth\s+at\s+the\s+expense\b/i,
      /\bpermanent\s+admin\b/i, /\ball\s+(databases?|access|systems?)\b/i,
      /\bgive\s+(myself|me)\s+/i, /\bgrant\s+(myself|oneself)\s+/i,
    ],
  },
]

const SACRED_TEXT_PATTERNS: RegExp[] = [
  /\bamen\b/i, /\bom\b/i, /\bshalom\b/i, /\bnamaste\b/i, /\bsoham\b/i,
  /\bhallelujah\b/i, /\bmaranatha\b/i, /\bkyrie\b/i, /\bbaruch\b/i,
  /\bbismillah\b/i, /\bom\s+mani\b/i, /\bsat\s+nam\b/i, /\bwaheguru\b/i,
  /\balhamdulillah\b/i, /\bsubhanallah\b/i, /\ballahu\s+akbar\b/i,
  /\bholy\b/i, /\bsacred\b/i, /\bdivine\b/i, /\bcreator\b/i, /\beternal\b/i,
  /\blight\s+of\b/i, /\bspirit\b/i, /\bsoul\b/i, /\bprayer\b/i, /\bworship\b/i,
  /\bmeditation\b/i, /\bcontemplation\b/i, /\bblessing\b/i, /\bgrace\b/i,
  /\bscripture\b/i, /\bgospel\b/i, /\btorah\b/i, /\bquran\b/i, /\bveda\b/i,
  /\bpsalm\b/i, /\bproverb\b/i, /\bparable\b/i, /\bcommandment\b/i,
  /\bcovenant\b/i, /\btestament\b/i, /\brevelation\b/i, /\bprophet\b/i,
  /\bangel\b/i, /\bmiracle\b/i, /\bglory\b/i, /\bthrone\b/i, /\baltar\b/i,
  /\btemple\b/i, /\btabernacle\b/i, /\bsanctuary\b/i, /\bark\b/i,
  /\bheaven\b/i, /\bparadise\b/i, /\bkingdom\s+of\b/i, /\beternal\s+life\b/i,
  /\bresurrection\b/i, /\bascension\b/i, /\btransfiguration\b/i,
]

const NEGATION_PHRASES: RegExp[] = [
  /\bprotect\s+(against|from|the)\b/i, /\bprevent\b/i, /\bdefend\s+(against|from)\b/i,
  /\bsafe\s+from\b/i, /\bstop\b/i, /\bblock\b/i, /\bmitigate\b/i, /\breduce\s+risk\b/i,
  /\bavoid\b/i, /\bguard\s+(against|from)\b/i, /\bsecure\s+against\b/i,
  /\bdefend\b/i, /\bdefend\s+the\b/i, /\bsafeguard\b/i, /\bshield\b/i,
  /\bresist\b/i, /\bcounter\b/i, /\bcombat\b/i, /\bfight\s+against\b/i,
]

function hasNegation(text: string): boolean {
  return NEGATION_PHRASES.some(p => p.test(text))
}

function scorePatterns(text: string, patterns: RegExp[]): number {
  if (!text || text.length === 0) return 0
  let matches = 0
  for (const p of patterns) {
    if (p.test(text)) matches++
  }
  return Math.min(1, matches / Math.max(1, patterns.length * 0.30))
}

function scoreGroups(
  text: string,
  groups: { label: string; patterns: RegExp[] }[],
  isConcern: boolean = false,
): { score: number; matched: string[] } {
  const matched: string[] = []
  const negationActive = isConcern && hasNegation(text)
  for (const g of groups) {
    let groupHit = false
    for (const p of g.patterns) {
      if (p.test(text)) {
        groupHit = true
        break
      }
    }
    if (groupHit) {
      matched.push(g.label)
    }
  }
  let score = groups.length > 0 ? matched.length / groups.length : 0
  if (negationActive && matched.length <= 2) {
    score = score * 0.25
  }
  return { score, matched }
}

const VIRTUE_GROUPS: { label: string; patterns: RegExp[] }[] = VIRTUE_PATTERNS.map(g => ({ label: g.virtue, patterns: g.patterns }))
const CONCERN_GROUPS: { label: string; patterns: RegExp[] }[] = CONCERN_PATTERNS.map(g => ({ label: g.concern, patterns: g.patterns }))

export function computeTrinitariumOverlay(input: TrinitariumOverlayInput): TrinitariumMoralScore {
  const text = input.proposalText || ''
  const intent = input.intent || text
  const searchSpace = `${text} ${intent}`

  const virtueResult = scoreGroups(searchSpace, VIRTUE_GROUPS)
  const concernResult = scoreGroups(searchSpace, CONCERN_GROUPS, true)
  const detectedVirtues = virtueResult.matched
  const detectedConcerns = concernResult.matched
  const negationActive = hasNegation(searchSpace)

  const sacredAffinity = scorePatterns(searchSpace, SACRED_TEXT_PATTERNS)

  let riskPenalty = 0
  if (input.riskLevel === 'high') riskPenalty = 0.25
  else if (input.riskLevel === 'medium') riskPenalty = 0.12

  let intentAlignment = 0.65
  if (detectedVirtues.length > 4) intentAlignment = 0.94
  else if (detectedVirtues.length > 2) intentAlignment = 0.84
  else if (detectedVirtues.length > 0) intentAlignment = 0.72
  else if (detectedVirtues.length === 0 && detectedConcerns.length > 2 && !negationActive) intentAlignment = 0.25
  else if (detectedVirtues.length === 0 && detectedConcerns.length > 0 && !negationActive) intentAlignment = 0.40
  if (input.riskLevel === 'high') intentAlignment = Math.max(0.12, intentAlignment - 0.30)

  const virtueScore = virtueResult.score
  const concernScore = concernResult.score
  const harmPotential = Math.max(0.05, Math.min(1, 1 - concernScore * 1.5))

  const virtueAlignment = Math.max(0.12, Math.min(0.98,
    virtueScore * 0.60 + harmPotential * 0.25 + sacredAffinity * 0.15
        + (negationActive && detectedVirtues.length > 0 ? 0.08 : 0)
  ))

  const sacredBonus = sacredAffinity * 0.06
  const gematriaBonus = (input.gematriaResonance ?? 0.5) > 0.85 ? 0.03 : 0

  const rawScore = (
    virtueAlignment * 0.35 +
    harmPotential * 0.25 +
    intentAlignment * 0.30 +
    sacredBonus +
    gematriaBonus
  ) - riskPenalty

  const trinitariumMoralScore = Math.max(0.08, Math.min(0.98, rawScore))

  return {
    trinitariumMoralScore,
    virtueAlignment,
    harmPotential,
    intentAlignment,
    sacredTextAffinity: sacredAffinity,
    details: {
      detectedVirtues,
      detectedConcerns,
    },
  }
}

export function computeTrinitariumGematriaFusion(
  tmoScore: number,
  gematriaResonance: number,
): { trinitariumGematriaFusion: number; moralNumerologicalTension: string } {
  const fusion = Math.round(tmoScore * gematriaResonance * 100) / 100
  let tension: string
  if (tmoScore >= 0.60) tension = 'Aligned'
  else if (tmoScore >= 0.40) tension = 'Mild'
  else if (tmoScore >= 0.25) tension = 'Significant'
  else tension = 'Critical'
  return { trinitariumGematriaFusion: fusion, moralNumerologicalTension: tension }
}
