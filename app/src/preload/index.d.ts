import type { FunguApi } from './index'

declare global {
  interface Window {
    fungu: FunguApi
  }
}

export {}
