import { Button, Heading, Link, Text } from '@react-email/components'
import { AuthEmailLayout, authEmailStyles } from './auth-email-layout'

interface InviteEmailProps {
  siteName: string
  siteUrl: string
  confirmationUrl: string
}

export const InviteEmail = ({ siteName, siteUrl, confirmationUrl }: InviteEmailProps) => (
  <AuthEmailLayout preview={`You've been invited to join ${siteName}`} siteName={siteName} siteUrl={siteUrl}>
    <Heading style={authEmailStyles.heading}>You've been invited</Heading>
    <Text style={authEmailStyles.text}>
      You've been invited to join{' '}
      <Link href={siteUrl} style={authEmailStyles.link}>
        <strong>{siteName}</strong>
      </Link>
      . Click the button below to accept the invitation and create your account.
    </Text>
    <Button className="dm-btn" style={authEmailStyles.button} href={confirmationUrl}>
      Accept Invitation
    </Button>
    <Text style={authEmailStyles.footer}>
      If you weren't expecting this invitation, you can safely ignore this email.
    </Text>
  </AuthEmailLayout>
)

export default InviteEmail
