import { interpolationFormat } from "@galacticcouncil/utils"
import i18next from "i18next"
import { initReactI18next } from "react-i18next"

import borrow from "@/i18n/locales/en/borrow.json"
import common from "@/i18n/locales/en/common.json"
import juicer from "@/i18n/locales/en/juicer.json"
import liquidity from "@/i18n/locales/en/liquidity.json"
import looper from "@/i18n/locales/en/looper.json"
import onramp from "@/i18n/locales/en/onramp.json"
import staking from "@/i18n/locales/en/staking.json"
import stats from "@/i18n/locales/en/stats.json"
import strategies from "@/i18n/locales/en/strategies.json"
import trade from "@/i18n/locales/en/trade.json"
import wallet from "@/i18n/locales/en/wallet.json"
import xcm from "@/i18n/locales/en/xcm.json"

export const defaultNS = "common"
export const resources = {
  en: {
    common,
    liquidity,
    trade,
    wallet,
    borrow,
    staking,
    xcm,
    stats,
    strategies,
    looper,
    onramp,
    juicer,
  },
} as const

const i18n = i18next.createInstance()

i18n.use(initReactI18next).init({
  defaultNS,
  resources,
  fallbackLng: "en",
  lng: "en",
  interpolation: {
    format: interpolationFormat,
    escapeValue: false,
  },
})

export default i18n
