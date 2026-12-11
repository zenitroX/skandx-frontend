import { Toaster as Sonner } from "sonner";

const Toaster = ({ theme = "light", ...props }) => {
  return (
    <Sonner
      theme={theme}
      className="toaster group"
      toastOptions={{
        // Icon sits beside the title line, not centred on title + description.
        classNames: { toast: "!items-start !gap-0.5", icon: "!mt-0.5 !mr-0 !w-3" },
      }}
      icons={{
        success: <span className="material-icons-outlined size-2.5 text-verified" aria-hidden="true">check_circle_outline</span>,
        info: <span className="material-icons-outlined size-2.5 text-foreground" aria-hidden="true">info</span>,
        warning: <span className="material-icons-outlined size-2.5 text-pending" aria-hidden="true">warning_amber</span>,
        error: <span className="material-icons-outlined size-2.5 text-destructive" aria-hidden="true">cancel</span>,
        loading: <span className="material-icons-outlined size-2.5 animate-spin" aria-hidden="true">autorenew</span>,
      }}
      style={{
        "--normal-bg": "var(--popover)",
        "--normal-text": "var(--popover-foreground)",
        "--normal-border": "var(--border)",
        "--border-radius": "var(--radius)",
      }}
      {...props}
    />
  );
};

export { Toaster };
