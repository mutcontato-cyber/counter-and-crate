import * as React from 'react'

import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Img,
  Link,
  Preview,
  Section,
  Text,
} from '@react-email/components'

interface RecoveryEmailProps {
  siteName: string
  siteUrl?: string
  recipient?: string
  confirmationUrl: string
}

const LOGO_PATH = '/__l5e/assets-v1/0f92f052-a94b-4da8-9ce1-e9a38c565ac0/mutpdv-logo.png'

export const RecoveryEmail = ({
  siteName,
  siteUrl = 'https://mutpdv.com.br',
  recipient,
  confirmationUrl,
}: RecoveryEmailProps) => (
  <Html lang="pt-BR" dir="ltr">
    <Head />
    <Preview>Crie uma nova senha para entrar no {siteName}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Section style={header}>
          <Link href={siteUrl}>
            <Img src={`${siteUrl}${LOGO_PATH}`} width="180" height="55" alt={siteName} style={logo} />
          </Link>
        </Section>

        <Heading style={h1}>Crie uma nova senha</Heading>
        <Text style={text}>Olá!</Text>
        <Text style={text}>
          Recebemos um pedido para alterar a senha da sua conta no {siteName}
          {recipient ? (
            <>
              {' '}(<strong>{recipient}</strong>)
            </>
          ) : null}
          . Para continuar, clique no botão abaixo e escolha uma nova senha.
        </Text>

        <Section style={buttonWrap}>
          <Button className="dm-btn" style={button} href={confirmationUrl}>
            Criar nova senha
          </Button>
        </Section>

        <Section style={box}>
          <Text style={boxTitle}>Como funciona</Text>
          <Text style={boxLine}>1. Clique em “Criar nova senha”.</Text>
          <Text style={boxLine}>2. Digite a nova senha duas vezes e salve.</Text>
          <Text style={boxLine}>3. Entre no sistema com a nova senha.</Text>
        </Section>

        <Text style={text}>
          Por segurança, este link só pode ser usado uma vez e vale por tempo limitado. Se ele
          expirar, peça outro em “Esqueci minha senha” na tela de entrada.
        </Text>

        <Text style={small}>
          Se o botão não abrir, copie e cole este endereço no navegador:
          <br />
          <Link href={confirmationUrl} style={link}>
            {confirmationUrl}
          </Link>
        </Text>

        <Hr style={hr} />

        <Text style={footer}>
          <strong>Não foi você?</strong> Pode ignorar este e-mail: sua senha continua a mesma e
          ninguém consegue entrar na sua conta por este pedido. Nunca informe sua senha a outras
          pessoas — a equipe do {siteName} não pede senha por e-mail, telefone ou mensagem.
        </Text>
        <Text style={footer}>
          {siteName} — sistema de gestão e frente de caixa
          <br />
          <Link href={siteUrl} style={link}>
            {siteUrl.replace(/^https?:\/\//, '')}
          </Link>
        </Text>
      </Container>
    </Body>
  </Html>
)

export default RecoveryEmail

const main = { backgroundColor: '#ffffff', fontFamily: 'Arial, Helvetica, sans-serif' }
const container = { padding: '0 25px 32px', maxWidth: '560px', borderTop: '6px solid #f5c542' }
const header = { padding: '28px 0 20px' }
const logo = { display: 'block' as const, border: '0' }
const h1 = {
  fontSize: '24px',
  fontWeight: 'bold' as const,
  color: '#171717',
  margin: '0 0 18px',
}
const text = {
  fontSize: '15px',
  color: '#3f4147',
  lineHeight: '1.6',
  margin: '0 0 16px',
}
const buttonWrap = { padding: '8px 0 24px' }
const button = {
  backgroundColor: '#f5c542',
  color: '#171717',
  fontSize: '16px',
  fontWeight: 'bold' as const,
  border: '1px solid #f5c542',
  borderRadius: '8px',
  padding: '14px 28px',
  textDecoration: 'none',
}
const box = {
  backgroundColor: '#fff8e1',
  border: '1px solid #f5e3a3',
  borderRadius: '8px',
  padding: '14px 18px',
  margin: '0 0 20px',
}
const boxTitle = { fontSize: '14px', fontWeight: 'bold' as const, color: '#171717', margin: '0 0 6px' }
const boxLine = { fontSize: '14px', color: '#3f4147', lineHeight: '1.5', margin: '0' }
const small = { fontSize: '12px', color: '#6b6d73', lineHeight: '1.5', margin: '0 0 8px', wordBreak: 'break-all' as const }
const link = { color: '#8a6500', textDecoration: 'underline' }
const hr = { borderColor: '#e6e6e6', margin: '24px 0 18px' }
const footer = { fontSize: '12px', color: '#6b6d73', lineHeight: '1.6', margin: '0 0 12px' }
