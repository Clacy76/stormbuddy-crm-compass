import React from 'react'
import { Body, Button, Container, Head, Heading, Html, Preview, Text } from '@react-email/components'
import type { TemplateEntry } from './registry'

interface Props { leader?: string; crewName?: string; companyName?: string; link?: string; expires?: string }

const Email = ({ leader, crewName, companyName, link, expires }: Props) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>{`${companyName || 'Your contractor'} invited ${crewName || 'your crew'} to their crew portal`}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Heading style={h1}>Your crew portal is ready</Heading>
        <Text style={text}>{leader ? `Hi ${leader},` : 'Hi there,'}</Text>
        <Text style={text}>{companyName || 'Your roofing contractor'} invited <b>{crewName || 'your crew'}</b> to view assigned jobs, material orders and delivery details, send messages, request materials and post progress photos.</Text>
        <Button href={link || '#'} style={button}>Open crew portal</Button>
        <Text style={muted}>You'll confirm this email address when you open it. Keep this link private and bookmark it to come back for future jobs. {expires ? `It works until ${expires}.` : ''}</Text>
        <Text style={muted}>Sent with StormBuddy</Text>
      </Container>
    </Body>
  </Html>
)

export const template = {
  component: Email,
  subject: (d: Record<string, any>) => `${d['companyName'] || 'Your contractor'} — crew portal invite`,
  displayName: 'Crew portal invite',
  previewData: { leader: 'Marco', crewName: 'Apex Roofing Crew', companyName: 'Lone Star Roofing', link: 'https://example.com', expires: 'Dec 1, 2026' },
} satisfies TemplateEntry

const main = { backgroundColor: '#ffffff', fontFamily: 'Arial, sans-serif' }
const container = { padding: '24px 28px', maxWidth: '520px' }
const h1 = { fontSize: '22px', color: '#0f172a' }
const text = { fontSize: '15px', color: '#334155', lineHeight: '22px' }
const muted = { fontSize: '12px', color: '#64748b' }
const button = { backgroundColor: '#b32d1f', color: '#ffffff', padding: '12px 20px', borderRadius: '8px', fontWeight: 'bold', textDecoration: 'none' }
