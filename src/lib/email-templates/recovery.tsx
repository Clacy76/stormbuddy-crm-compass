import { Button, Heading, Text } from '@react-email/components'
import { AuthEmailLayout, authEmailStyles } from './auth-email-layout'

interface RecoveryEmailProps {
  siteName: string
  siteUrl: string
  confirmationUrl: string
}

export const RecoveryEmail = ({ siteName, siteUrl, confirmationUrl }: RecoveryEmailProps) => (
  <AuthEmailLayout preview={`Reset your password for ${siteName}`} siteName={siteName} siteUrl={siteUrl}>
    <Heading style={authEmailStyles.heading}>Reset your password</Heading>
    <Text style={authEmailStyles.text}>
      We received a request to reset your password for {siteName}. Click the button below to choose a new password.
    </Text>
    <Button className="dm-btn" style={authEmailStyles.button} href={confirmationUrl}>
      Reset Password
    </Button>
    <Text style={authEmailStyles.footer}>
      If you didn't request a password reset, you can safely ignore this email. Your password will not be changed.
    </Text>
  </AuthEmailLayout>
)

export default RecoveryEmail
