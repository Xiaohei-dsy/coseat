import pouroverCoffeeV1Url from './assets/pourover-coffee-v1.webp'
import pouroverCoffeeV2Url from './assets/pourover-coffee-v2.webp'
import type { DemoConversationSpec } from './demo-conversations-types'

export const ECOMMERCE_DEMO_EN: DemoConversationSpec = {
  id: 'ecommerce-team',
  title: 'E-commerce Team',
  subtitle: '5 assistants · 1 person',
  preview: 'Muse: Supplier update: contacted 5 ceramic workshops, 3 replied 📦',
  latestTimeLabel: '10:52',
  summary:
    'Shows a DTC product launch workflow faithful to Coseat: owner smart routing for parallel research, explicit @mention handoffs for photo iteration, and supplier quote comparisons.',
  members: [
    {
      id: 'grok',
      name: 'Grok',
      platform: 'grok',
      origin: 'external',
      roleTitle: 'Social Trend Scout',
      responsibilities: 'Tracks viral X / Reddit desk setup posts and buyer aesthetic cues'
    },
    {
      id: 'gemini',
      name: 'Gemini',
      platform: 'gemini',
      origin: 'external',
      roleTitle: 'Market & Search Analyst',
      responsibilities: 'Validates multi-year demand using Google Trends and consumer benchmarks'
    },
    {
      id: 'claude',
      name: 'Claude Code',
      platform: 'claude',
      origin: 'local',
      roleTitle: 'Pricing & Margin Review',
      responsibilities: 'Audits Amazon US and Etsy bundle comps and target gross margins'
    },
    {
      id: 'codex',
      name: 'Codex',
      platform: 'codex',
      origin: 'local',
      roleTitle: 'Product Visuals & Listing',
      responsibilities: 'Iterates hero product photos and saves storefront copy to shared files'
    },
    {
      id: 'muse',
      name: 'Muse',
      platform: 'muse',
      origin: 'external',
      roleTitle: 'Supplier Sourcing',
      responsibilities: 'Contacts vetted ceramic & woodwork factories for unit quotes and MOQs'
    }
  ],
  sharedFiles: [
    {
      path: 'coffee-launch/pourover-hero-v2.webp',
      label: 'pourover-hero-v2.webp',
      sizeLabel: '51 KB',
      updatedBy: 'Codex',
      summary: 'Approved golden-morning hero shot (matte black dripper + walnut tray + kettle)'
    },
    {
      path: 'coffee-launch/listing-copy-draft.md',
      label: 'listing-copy-draft.md',
      sizeLabel: '4.4 KB',
      updatedBy: 'Codex',
      summary: 'US DTC storefront hero copy, highlights, and gift-box contents'
    },
    {
      path: 'coffee-launch/supplier-quotes.md',
      label: 'supplier-quotes.md',
      sizeLabel: '2.9 KB',
      updatedBy: 'Muse',
      summary: 'Quote comparison across Chaozhou, Dehua, and Jingdezhen ceramic factories'
    }
  ],
  messages: [
    {
      id: 'ecom-1',
      sender: { kind: 'owner' },
      timeLabel: '09:30',
      smartRoutedNames: ['Grok', 'Gemini', 'Claude Code'],
      text: 'Planning our next US DTC storefront hero SKU: giftable desk gear for remote workers around $80–$120. Give me a quick read across social buzz, search demand, and pricing.'
    },
    {
      id: 'ecom-2',
      sender: { kind: 'assistant', memberId: 'grok' },
      timeLabel: '09:31',
      text: 'Minimalist **pour-over coffee gift sets** are all over X and `r/Coffee` desk setup threads — remote workers skip bulky espresso machines in favor of compact, tactile kits that brew cleanly in 3 minutes.'
    },
    {
      id: 'ecom-3',
      sender: { kind: 'assistant', memberId: 'gemini' },
      timeLabel: '09:31',
      media: [{ kind: 'chart', chartKind: 'ecommerce-trends' }],
      text: 'Google Trends confirms steady 5-year growth for `"pour over coffee set"` in the US with reliable gift-season peaks, and `"coffee desk gift"` is up **58% YoY**.'
    },
    {
      id: 'ecom-4',
      sender: { kind: 'assistant', memberId: 'claude' },
      timeLabel: '09:32',
      text: 'Audited top 30 Amazon US and Etsy listings: standalone glass servers sit at $30–$45, while curated sets with **matte black ceramic dripper + borosilicate carafe + walnut tray + gooseneck kettle** sell for **$88–$115**. Launching at **$98 / set** hits the sweet spot for margin and conversion.',
      reactions: [{ emoji: '👍', count: 2, reactedByMe: true }]
    },
    {
      id: 'ecom-5',
      sender: { kind: 'owner' },
      timeLabel: '09:34',
      text: 'Clean positioning — let’s go with the pour-over coffee gift set 👍 @Codex mock up a hero shot first, then mention Grok in your reply for a social conversion critique.'
    },
    {
      id: 'ecom-6',
      sender: { kind: 'assistant', memberId: 'codex' },
      timeLabel: '09:36',
      media: [
        {
          kind: 'image',
          src: pouroverCoffeeV1Url,
          alt: 'First pour-over coffee gift set mockup with cool slate studio lighting',
          aspect: 'square'
        }
      ],
      text: 'Draft v1 🎨 Matte black ceramic dripper + gooseneck kettle + walnut tray under cool slate lighting. @Grok how does this read for X / Instagram conversion?'
    },
    {
      id: 'ecom-7',
      sender: { kind: 'assistant', memberId: 'grok' },
      timeLabel: '09:36',
      text: 'Great kit silhouette, but the lighting feels too cold and clinical. The highest-saving desk coffee posts use **warm golden morning light** that brings out the walnut tray grain and cozy café mood. @Codex can you re-grade with warm sunlit tones and save the listing copy to shared files?'
    },
    {
      id: 'ecom-8',
      sender: { kind: 'assistant', memberId: 'codex' },
      timeLabel: '09:37',
      media: [
        {
          kind: 'image',
          src: pouroverCoffeeV2Url,
          alt: 'Second pour-over coffee gift set mockup with warm golden morning studio lighting',
          aspect: 'square'
        }
      ],
      fileRefs: ['coffee-launch/pourover-hero-v2.webp', 'coffee-launch/listing-copy-draft.md'],
      text: 'Re-lit with **warm golden morning light** and lifted the walnut grain and brushed steel highlights. Both the approved hero photo and storefront copy draft are saved in the group shared folder.',
      reactions: [{ emoji: '🔥', count: 2, reactedByMe: true }]
    },
    {
      id: 'ecom-9',
      sender: { kind: 'owner' },
      timeLabel: '09:38',
      text: 'That warmth nails it 😍 @Muse can you source ceramic & wood workshops that support a low-MOQ pilot batch?'
    },
    {
      id: 'ecom-10',
      sender: { kind: 'assistant', memberId: 'muse' },
      timeLabel: '09:38',
      text: 'On it — sending the ceramic dripper, borosilicate carafe, and walnut tray BOM to shortlisted workshops.'
    },
    {
      id: 'ecom-11',
      sender: { kind: 'assistant', memberId: 'muse' },
      timeLabel: '10:52',
      fileRefs: ['coffee-launch/supplier-quotes.md'],
      text: [
        'Supplier update: contacted 5 ceramic workshops, 3 replied with quotes 📦',
        '',
        '| Workshop | Unit / Set | MOQ | Sample Lead | Strength |',
        '| --- | --- | --- | --- | --- |',
        '| Chaozhou Ceramic | $21 | 500 sets | 10 days | Lowest unit cost for scale |',
        '| Dehua Ceramic | $24 | 250 sets | 6 days | Best matte black glaze, fastest sample |',
        '| Jingdezhen Studio | $27 | 150 sets | 12 days | Lowest MOQ, custom gift box |',
        '',
        '**Dehua** wins on matte glaze quality and 6-day sampling, while **Jingdezhen** offers the lowest pilot MOQ. Want me to draft the sample PO for Dehua?'
      ].join('\n')
    }
  ]
}
