import { FrostedGlassAuth } from "@/components/auth/FrostedGlassAuth"

export default async function LoginPage() {
  // Demo build: one "Enter demo" button instead of the sign-in form. Imported here so normal builds drop it.
  if (process.env.NEXT_PUBLIC_DEMO === "1") {
    const { default: DemoEntry } = await import("@/components/demo/DemoEntry")
    return (
      <div className="min-h-screen w-full flex items-center justify-center p-4 bg-[#648768]">
        <DemoEntry />
      </div>
    )
  }
  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 bg-[#648768]">
      <FrostedGlassAuth initialMode="login" />
    </div>
  )
}
