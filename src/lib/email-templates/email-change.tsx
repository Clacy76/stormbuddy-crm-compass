import { Button, Heading, Link, Text } from '@react-email/components'
import { AuthEmailLayout, authEmailStyles } from './auth-email-layout'

interface EmailChangeEmailProps {
  siteName: string
  siteUrl: string
  // For the new-recipient half of a secure change, oldEmail remains the current address.
  oldEmail: string
  email: string
  newEmail: string
  confirmationUrl: string
}

export const EmailChangeEmail = ({ siteName, siteUrl, oldEmail, newEmail, confirmationUrl }: EmailChangeEmailProps) => (
  <AuthEmailLayout preview={`Confirm your email change for ${siteName}`} siteName={siteName} siteUrl={siteUrl}>
    <Heading style={authEmailStyles.heading}>Confirm your email change</Heading>
    <Text style={authEmailStyles.text}>
      You requested to change your email address for {siteName} from{' '}
      <Link href={`mailto:${oldEmail}`} style={authEmailStyles.link}>
        {oldEmail}
      </Link>{' '}
      to{' '}
      <Link href={`mailto:${newEmail}`} style={authEmailStyles.link}>
        {newEmail}
      </Link>
      .
    </Text>
    <Text style={authEmailStyles.text}>Click the button below to confirm this change:</Text>
    <Button className="dm-btn" style={authEmailStyles.button} href={confirmationUrl}>
      Confirm Email Change
    </Button>
    <Text style={authEmailStyles.footer}>
      If you didn't request this change, please secure your account immediately.
    </Text>
  </AuthEmailLayout>
)

export default EmailChangeEmail
