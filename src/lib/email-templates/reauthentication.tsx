import { Heading, Text } from '@react-email/components'
import { AuthEmailLayout, authEmailStyles } from './auth-email-layout'

interface ReauthenticationEmailProps {
  siteName: string
  siteUrl: string
  token: string
}

export const ReauthenticationEmail = ({ siteName, siteUrl, token }: ReauthenticationEmailProps) => (
  <AuthEmailLayout preview={`Your ${siteName} verification code`} siteName={siteName} siteUrl={siteUrl}>
    <Heading style={authEmailStyles.heading}>Confirm it's you</Heading>
    <Text style={authEmailStyles.text}>Use the code below to confirm your identity:</Text>
    <Text style={authEmailStyles.code}>{token}</Text>
    <Text style={authEmailStyles.footer}>
      This code will expire shortly. If you didn't request this, you can safely ignore this email.
    </Text>
  </AuthEmailLayout>
)

export default ReauthenticationEmail
