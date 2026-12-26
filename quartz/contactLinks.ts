export type ContactIconName = "topmate" | "resume" | "linkedin" | "email" | "rss"

export interface ContactLink {
  label: string
  href: string
  icon: ContactIconName
  external?: boolean
}

export const contactLinks: ContactLink[] = [
  { label: "Topmate", href: "https://topmate.io/suryaanshrai/", icon: "topmate", external: true },
  { label: "Resume", href: "https://resume.suryaansh.dev/", icon: "resume", external: true },
  {
    label: "LinkedIn",
    href: "https://www.linkedin.com/in/suryaansh-rai/",
    icon: "linkedin",
    external: true,
  },
  { label: "Email", href: "mailto:contact@suryaansh.dev", icon: "email" },
  { label: "RSS", href: "/index.xml", icon: "rss" },
]
