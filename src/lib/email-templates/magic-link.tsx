import { Button, Heading, Text } from '@react-email/components'
import { AuthEmailLayout, authEmailStyles } from './auth-email-layout'

interface MagicLinkEmailProps {
  siteName: string
  siteUrl: string
  confirmationUrl: string
}

export const MagicLinkEmail = ({ siteName, siteUrl, confirmationUrl }: MagicLinkEmailProps) => (
  <AuthEmailLayout preview={`Your login link for ${siteName}`} siteName={siteName} siteUrl={siteUrl}>
    <Heading style={authEmailStyles.heading}>Your login link</Heading>
    <Text style={authEmailStyles.text}>
      Click the button below to log in to {siteName}. This link will expire shortly.
    </Text>
    <Button className="dm-btn" style={authEmailStyles.button} href={confirmationUrl}>
      Log In
    </Button>
    <Text style={authEmailStyles.footer}>
      If you didn't request this link, you can safely ignore this email.
    </Text>
  </AuthEmailLayout>
)

export default MagicLinkEmail
