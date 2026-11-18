import React from 'react'
import { Body, Container, Head, Heading, Html, Link, Preview, Section, Text } from '@react-email/components'
import type { TemplateEntry } from './registry'

interface Props { companyName?: string; customerName?: string; proposalTitle?: string; body?: string }

function PreservedText({ body }: { body: string }) {
  const lines = body.split('\n')
  return <Section>{lines.map((line, index) => {
    const parts = line.split(/(https:\/\/[^\s]+)/g)
    return <Text key={index} style={bodyText}>{parts.map((part, partIndex) => /^https:\/\/[^\s]+$/.test(part)
      ? <Link key={partIndex} href={part} style={link}>{part}</Link>
      : <React.Fragment key={partIndex}>{part}</React.Fragment>)}</Text>
  })}</Section>
}

const Email = ({ companyName, customerName, proposalTitle, body }: Props) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>{`${companyName || 'Your contractor'} sent ${proposalTitle || 'a proposal'} for review`}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Heading style={heading}>{companyName || 'Your contractor'}</Heading>
        <Text style={title}>{proposalTitle || 'Proposal for your review'}</Text>
        <Text style={bodyText}>{customerName ? `Hi ${customerName},` : 'Hi there,'}</Text>
        <PreservedText body={body || 'Your proposal is ready for review.'} />
        <Text style={footer}>Reply to this email to contact {companyName || 'your contractor'}.</Text>
      </Container>
    </Body>
  </Html>
)

export const template = {
  component: Email,
  subject: (d: Record<string, any>) => String(d['subject'] || `Proposal from ${d['companyName'] || 'your contractor'}`),
  displayName: 'Proposal delivery',
  previewData: { companyName: 'Example Roofing', customerName: 'Jordan', proposalTitle: 'Roof replacement proposal', subject: 'Your roofing proposal', body: 'Thank you for the opportunity.\n\nTotal $12,000\n\nReview: https://example.com/proposal' },
} satisfies TemplateEntry

const main = { backgroundColor: '#ffffff', fontFamily: 'Arial, sans-serif' }
const container = { padding: '24px 28px', maxWidth: '620px' }
const heading = { fontSize: '22px', color: '#172C47', marginBottom: '8px' }
const title = { fontSize: '17px', color: '#172C47', fontWeight: 'bold' }
const bodyText = { fontSize: '14px', color: '#334155', lineHeight: '21px', margin: '4px 0', whiteSpace: 'pre-wrap' as const }
const link = { color: '#c44d20', textDecoration: 'underline', overflowWrap: 'anywhere' as const }
const footer = { fontSize: '12px', color: '#64748b', marginTop: '24px', borderTop: '1px solid #e2e8f0', paddingTop: '16px' }
