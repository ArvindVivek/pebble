import type { CSSProperties, ReactNode } from "react";
import type { Capture } from "@/contracts/run";

interface FrameProps {
  capture: Capture;
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
}

/** The screen area: exactly the capture's shape, so annotation fractions land on the pixels they name. */
function Screen({ capture, children, className = "" }: { capture: Capture; children?: ReactNode; className?: string }) {
  return (
    <div className={`relative overflow-hidden bg-white ${className}`} style={{ aspectRatio: `${capture.width} / ${capture.height}` }}>
      {children}
    </div>
  );
}

/** A laptop around a desktop capture: dark bezel with a camera dot, then the hinge and base. */
export function LaptopFrame({ capture, children, className = "", style }: FrameProps) {
  return (
    <div className={`w-full ${className}`} style={style}>
      <div className="relative rounded-t-[14px] border border-[#2c2d31] bg-[#0c0d0f] px-[1.8%] pb-[1.8%] pt-[2.6%] shadow-[0_24px_60px_-24px_rgba(0,0,0,0.8)]">
        <span className="absolute left-1/2 top-[1%] block h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-[#2a2b30]" aria-hidden="true" />
        <Screen capture={capture} className="rounded-[2px]">{children}</Screen>
      </div>
      <div className="relative -mx-[4%] h-3 rounded-b-[12px] border border-t-0 border-[#2c2d31] bg-gradient-to-b from-[#3a3b40] to-[#18191c]" aria-hidden="true">
        <span className="absolute left-1/2 top-0 block h-1 w-[16%] -translate-x-1/2 rounded-b-md bg-[#121315]" />
      </div>
    </div>
  );
}

/**
 * An iPhone around a phone capture: rounded bezel, a status bar with the Dynamic Island above
 * the capture (so the island never covers the page), and a home bar below it.
 */
export function PhoneFrame({ capture, children, className = "", style }: FrameProps) {
  return (
    <div
      className={`relative rounded-[44px] border border-[#2c2d31] bg-[#0c0d0f] p-[10px] shadow-[0_24px_60px_-24px_rgba(0,0,0,0.8)] ${className}`}
      style={style}
    >
      <div className="overflow-hidden rounded-[34px] bg-white">
        <div className="relative flex items-center justify-between px-[9%] text-[11px] font-semibold text-black" style={{ aspectRatio: "390 / 40" }} aria-hidden="true">
          <span className="nums">9:41</span>
          <span className="absolute left-1/2 top-1/2 block h-[62%] w-[30%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-black" />
          <span className="block h-2.5 w-5 rounded-[3px] border border-black/60 p-px">
            <span className="block h-full w-3/4 rounded-[1px] bg-black/80" />
          </span>
        </div>
        <Screen capture={capture}>{children}</Screen>
        <div className="flex items-center justify-center" style={{ aspectRatio: "390 / 22" }} aria-hidden="true">
          <span className="block h-[5px] w-[34%] rounded-full bg-black/85" />
        </div>
      </div>
    </div>
  );
}

/** The right device for a capture: an iPhone for phone shots, a laptop for desktop ones. */
export function DeviceFrame(props: FrameProps) {
  return props.capture.device === "phone" ? <PhoneFrame {...props} /> : <LaptopFrame {...props} />;
}
