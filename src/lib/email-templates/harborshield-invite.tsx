import React from 'react'
import { Body, Button, Container, Head, Heading, Html, Preview, Text } from '@react-email/components'
import type { TemplateEntry } from './registry'

interface Props { companyName?: string; homeownerName?: string; link?: string; email?: string; expires?: string }

const Email = ({ companyName, homeownerName, link, email, expires }: Props) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>{`${companyName || 'Your contractor'} invited you to connect in HarborShield 360`}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Heading style={h1}>Your HarborShield 360 invitation</Heading>
        <Text style={text}>{homeownerName ? `Hi ${homeownerName},` : 'Hello,'}</Text>
        <Text style={text}><b>{companyName || 'Your contractor'}</b> invited you to connect with them in HarborShield 360, the homeowner app where you can follow your project and message them.</Text>
        <Button href={link || '#'} style={button}>Open my invitation</Button>
        <Text style={text}>You will sign in to HarborShield 360, or create your account there{email ? ` with ${email}` : ' with this email address'}. HarborShield 360 confirms that address with you before the invitation can be accepted, and the invitation cannot be used by a different email.</Text>
        <Text style={muted}>Accepting does not authorize automated calls, texts or emails. {expires ? `This invitation expires on ${expires}. ` : ''}If you were not expecting it, you can ignore this message.</Text>
        <Text style={muted}>Sent with StormBuddy on behalf of {companyName || 'your contractor'}</Text>
      </Container>
    </Body>
  </Html>
)

export const template = {
  component: Email,
  subject: (d: Record<string, any>) => `${d['companyName'] || 'Your contractor'} invited you to HarborShield 360`,
  displayName: 'HarborShield 360 invitation',
  previewData: { companyName: 'Example Roofing', homeownerName: 'Jane Sample', link: 'https://example.com', email: 'jane@example.com', expires: 'December 16, 2026' },
} satisfies TemplateEntry

const main = { backgroundColor: '#ffffff', fontFamily: 'Arial, sans-serif' }
const container = { padding: '24px 28px', maxWidth: '520px' }
const h1 = { fontSize: '22px', color: '#172C47' }
const text = { fontSize: '15px', color: '#334155', lineHeight: '22px' }
const muted = { fontSize: '12px', color: '#64748b', lineHeight: '18px' }
const button = { backgroundColor: '#172C47', color: '#ffffff', padding: '12px 20px', borderRadius: '8px', fontWeight: 'bold', textDecoration: 'none' }
