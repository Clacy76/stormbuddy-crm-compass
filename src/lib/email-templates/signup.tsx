import { Button, Heading, Link, Text } from '@react-email/components'
import { AuthEmailLayout, authEmailStyles } from './auth-email-layout'

interface SignupEmailProps {
  siteName: string
  siteUrl: string
  recipient: string
  confirmationUrl: string
}

export const SignupEmail = ({ siteName, siteUrl, recipient, confirmationUrl }: SignupEmailProps) => (
  <AuthEmailLayout preview={`Confirm your email for ${siteName}`} siteName={siteName} siteUrl={siteUrl}>
    <Heading style={authEmailStyles.heading}>Confirm your email</Heading>
    <Text style={authEmailStyles.text}>
      Thanks for signing up for{' '}
      <Link href={siteUrl} style={authEmailStyles.link}>
        <strong>{siteName}</strong>
      </Link>
      !
    </Text>
    <Text style={authEmailStyles.text}>
      Please confirm your email address (
      <Link href={`mailto:${recipient}`} style={authEmailStyles.link}>
        {recipient}
      </Link>
      ) by clicking the button below:
    </Text>
    <Button className="dm-btn" style={authEmailStyles.button} href={confirmationUrl}>
      Verify Email
    </Button>
    <Text style={authEmailStyles.footer}>
      If you didn't create an account, you can safely ignore this email.
    </Text>
  </AuthEmailLayout>
)

export default SignupEmail
