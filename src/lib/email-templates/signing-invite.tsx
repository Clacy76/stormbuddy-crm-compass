import React from 'react'
import { Body, Button, Container, Head, Heading, Html, Preview, Text } from '@react-email/components'
import type { TemplateEntry } from './registry'

interface Props { signerName?: string; companyName?: string; title?: string; link?: string; expires?: string }

const Email = ({ signerName, companyName, title, link, expires }: Props) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>{`${companyName || 'Your roofer'} sent you a document to sign`}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Heading style={h1}>Document ready for your signature</Heading>
        <Text style={text}>{signerName ? `Hi ${signerName},` : 'Hi there,'}</Text>
        <Text style={text}>{companyName || 'Your roofing company'} sent you <b>{title || 'a document'}</b> to review and sign.</Text>
        <Button href={link || '#'} style={button}>Review &amp; sign</Button>
        <Text style={muted}>{expires ? `This link expires on ${expires}.` : 'This link expires soon.'} If you weren't expecting this, you can ignore this email.</Text>
        <Text style={muted}>Sent with StormBuddy</Text>
      </Container>
    </Body>
  </Html>
)

export const template = {
  component: Email,
  subject: (d: Record<string, any>) => `Please sign: ${d['title'] || 'your document'}`,
  displayName: 'Signing invite',
  previewData: { signerName: 'Maria', companyName: 'Lone Star Roofing', title: 'Roof replacement agreement', link: 'https://example.com', expires: 'Nov 8, 2026' },
} satisfies TemplateEntry

const main = { backgroundColor: '#ffffff', fontFamily: 'Arial, sans-serif' }
const container = { padding: '24px 28px', maxWidth: '520px' }
const h1 = { fontSize: '22px', color: '#0f172a' }
const text = { fontSize: '15px', color: '#334155', lineHeight: '22px' }
const muted = { fontSize: '12px', color: '#64748b' }
const button = { backgroundColor: '#0ea5e9', color: '#ffffff', padding: '12px 20px', borderRadius: '8px', fontWeight: 'bold', textDecoration: 'none' }
