import { useTranslations } from "next-intl";

export function Footer({ center }: { center?: boolean }) {
  const t = useTranslations("common");
  return (
    <footer className="foot" style={center ? { justifyContent: "center", gap: 20 } : undefined}>
      <span>
        {center ? "" : `${t("product")} · `}
        {t("client")}
      </span>
      <span lang="en">{t("powered")}</span>
    </footer>
  );
}
