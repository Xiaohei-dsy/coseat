import { COSEAT_GITHUB_URL } from '../../../shared/branding/coseat-release-config'
import authorWechatQrUrl from './assets/author-wechat-qr.jpg'

/** Centralized external links shown in the IM rail help menu; omit null entries from UI. */
export const IM_HELP_LINKS: Record<
  'docs' | 'changelog' | 'github' | 'wechatGroup' | 'discord' | 'x',
  string | null
> = {
  docs: null,
  changelog: null,
  github: COSEAT_GITHUB_URL,
  wechatGroup: 'https://relay.coseat.chat/wechat',
  discord: null,
  x: null
}

export type ImAuthorContactConfig = {
  email: string | null
  wechatQrSrc: string | null
  wechatId: string | null
}

/** Centralized author contact channels shown in the IM rail help contact dialog; omit null entries from UI. */
export const IM_AUTHOR_CONTACT: ImAuthorContactConfig = {
  email: 'shaoyudai98@gmail.com',
  wechatQrSrc: authorWechatQrUrl,
  wechatId: null
}

export function hasAuthorContact(contact: ImAuthorContactConfig = IM_AUTHOR_CONTACT): boolean {
  return Boolean(contact.email?.trim() || contact.wechatQrSrc?.trim() || contact.wechatId?.trim())
}
