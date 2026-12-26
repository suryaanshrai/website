import { createContext, useContext } from "react"

// Popups must render inside the widget's shadow root, or they lose all styles.
export const PortalContainer = createContext<HTMLElement | null>(null)
export const usePortalContainer = () => useContext(PortalContainer)
