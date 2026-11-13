import React from 'react'
import { Body, Button, Container, Head, Heading, Html, Preview, Text } from '@react-email/components'
import type { TemplateEntry } from './registry'

interface Props { companyName?: string; role?: string; link?: string; expires?: string; sandbox?: boolean }

const roleNames: Record<string, string> = {
  owner: 'Owner', sales_manager: 'Sales manager', sales: 'Sales rep', pm: 'Project manager',
  office: 'Office manager', crew: 'Crew / subcontractor', admin: 'Company administrator',
}

const Email = ({ companyName, role, link, expires, sandbox }: Props) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>{`${companyName || 'Your company'} invited you to join their StormBuddy ${sandbox ? 'sandbox ' : ''}team`}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Heading style={h1}>Join your StormBuddy {sandbox ? 'sandbox ' : ''}team</Heading>
        <Text style={text}>{companyName || 'Your company'} invited you to join as <b>{roleNames[role || ''] || 'a team member'}</b>.</Text>
        {sandbox && <Text style={text}>This is an isolated training workspace. It does not include live customer data, paid seats or real supplier ordering.</Text>}
        <Text style={text}>Use this email address to sign in or create your account. The invitation works once and cannot be accepted by a different email address.</Text>
        <Button href={link || '#'} style={button}>Accept team invitation</Button>
        <Text style={muted}>{expires ? `This invitation expires on ${expires}. ` : ''}If you were not expecting this invitation, do not open the link.</Text>
        <Text style={muted}>Sent with StormBuddy</Text>
      </Container>
    </Body>
  </Html>
)

export const template = {
  component: Email,
  subject: (d: Record<string, any>) => `${d['companyName'] || 'Your company'} — StormBuddy team invitation`,
  displayName: 'Team invitation',
  previewData: { companyName: 'Example Roofing', role: 'sales', link: 'https://example.com', expires: 'November 27, 2026', sandbox: false },
} satisfies TemplateEntry

const main = { backgroundColor: '#ffffff', fontFamily: 'Arial, sans-serif' }
const container = { padding: '24px 28px', maxWidth: '520px' }
const h1 = { fontSize: '22px', color: '#172C47' }
const text = { fontSize: '15px', color: '#334155', lineHeight: '22px' }
const muted = { fontSize: '12px', color: '#64748b', lineHeight: '18px' }
const button = { backgroundColor: '#172C47', color: '#ffffff', padding: '12px 20px', borderRadius: '8px', fontWeight: 'bold', textDecoration: 'none' }
