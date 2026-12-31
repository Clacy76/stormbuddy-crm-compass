import type { ReactNode } from 'react'
import {
  Body,
  Container,
  Head,
  Html,
  Img,
  Preview,
  Section,
  Text,
} from '@react-email/components'

interface AuthEmailLayoutProps {
  preview: string
  siteName: string
  siteUrl: string
  children: ReactNode
}

/** Shared StormBuddy branding for account and security emails. */
export const AuthEmailLayout = ({ preview, siteName, siteUrl, children }: AuthEmailLayoutProps) => (
  <Html lang="en" dir="ltr">
    <Head>
      <meta name="color-scheme" content="light" />
      <meta name="supported-color-schemes" content="light" />
      <style>{emailCss}</style>
    </Head>
    <Preview>{preview}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Section style={brandBar}>
          <Img
            src={`${siteUrl.replace(/\/+$/, '')}/oauth-app-logo.png`}
            alt=""
            width="160"
            height="64"
            style={logo}
          />
          <Text style={brandName}>{siteName}</Text>
          <Text style={tagline}>Construction intelligence for roofing teams</Text>
        </Section>
        <Section style={content}>{children}</Section>
        <Text style={footerBrand}>Sent by {siteName}</Text>
      </Container>
    </Body>
  </Html>
)

export const authEmailStyles = {
  heading: {
    fontSize: '24px',
    lineHeight: '30px',
    fontWeight: 700,
    color: '#172C47',
    margin: '0 0 20px',
  },
  text: {
    fontSize: '15px',
    color: '#334155',
    lineHeight: '24px',
    margin: '0 0 22px',
  },
  link: { color: '#B5471E', textDecoration: 'underline' },
  button: {
    backgroundColor: '#FF783D',
    color: '#172C47',
    fontSize: '15px',
    lineHeight: '20px',
    fontWeight: 700,
    border: '1px solid #FF783D',
    borderRadius: '8px',
    padding: '13px 22px',
    textDecoration: 'none',
  },
  footer: {
    fontSize: '12px',
    color: '#64748B',
    lineHeight: '18px',
    margin: '28px 0 0',
  },
  code: {
    fontFamily: 'Courier, monospace',
    fontSize: '30px',
    lineHeight: '38px',
    fontWeight: 700,
    letterSpacing: '6px',
    textAlign: 'center' as const,
    color: '#172C47',
    backgroundColor: '#F0F4F9',
    border: '1px solid #DBE3EC',
    borderRadius: '8px',
    padding: '14px 18px',
    margin: '0 0 26px',
  },
}

const main = {
  backgroundColor: '#ffffff',
  fontFamily: 'Arial, sans-serif',
  padding: '24px 0',
}
const container = {
  maxWidth: '560px',
  margin: '0 auto',
  backgroundColor: '#ffffff',
  border: '1px solid #DBE3EC',
  borderRadius: '12px',
}
const brandBar = {
  backgroundColor: '#172C47',
  padding: '24px 28px',
  borderRadius: '11px 11px 0 0',
  textAlign: 'center' as const,
}
const logo = { display: 'block', height: 'auto', margin: '0 auto 12px', borderRadius: '10px' }
const brandName = {
  color: '#ffffff',
  fontSize: '23px',
  lineHeight: '28px',
  fontWeight: 700,
  margin: '0',
}
const tagline = {
  color: '#DCE6F1',
  fontSize: '12px',
  lineHeight: '18px',
  margin: '5px 0 0',
}
const content = { padding: '28px 32px 8px' }
const footerBrand = {
  color: '#64748B',
  fontSize: '11px',
  lineHeight: '16px',
  textAlign: 'center' as const,
  padding: '16px 28px 22px',
  margin: '0',
}

// Keep this CSS free of characters React may escape inside a style text child.
const emailCss = `
  @media (prefers-color-scheme: dark) {
    .dm-btn { background-color: #FF783D !important; color: #172C47 !important; border-color: #FF783D !important; }
  }
  [data-ogsc] .dm-btn { background-color: #FF783D !important; color: #172C47 !important; border-color: #FF783D !important; }
  [data-ogsb] .dm-btn { background-color: #FF783D !important; color: #172C47 !important; border-color: #FF783D !important; }
`
