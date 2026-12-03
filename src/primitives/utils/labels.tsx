import { createContext, useContext, useMemo } from "react";
import type { ReactNode } from "react";

export interface HelpraLabels {
  readonly closeDialog: string;
  readonly loading: string;
  readonly reportError: string;
  readonly copy: string;
  readonly copied: string;
  readonly expand: string;
  readonly collapse: string;
  readonly jumpToLatest: string;
  readonly composerPlaceholder: string;
  readonly composerSend: string;
  readonly menuOpen: string;
  readonly menuBack: string;
  readonly navigation: string;
  readonly themeSwitchToDark: string;
  readonly themeSwitchToLight: string;
  readonly stepOf: (current: number, total: number) => string;
}

export const defaultHelpraLabels: HelpraLabels = {
  closeDialog: "Закрыть окно",
  loading: "Загрузка",
  reportError: "Сообщить о проблеме",
  copy: "Скопировать",
  copied: "Скопировано",
  expand: "Развернуть",
  collapse: "Свернуть",
  jumpToLatest: "К последнему",
  composerPlaceholder: "Напишите сообщение",
  composerSend: "Отправить",
  menuOpen: "Открыть меню",
  menuBack: "Назад",
  navigation: "Навигация",
  themeSwitchToDark: "Включить тёмную тему",
  themeSwitchToLight: "Включить светлую тему",
  stepOf: (current, total) => `Шаг ${current} из ${total}`
};

const HelpraLabelsContext = createContext<HelpraLabels>(defaultHelpraLabels);

export interface HelpraLabelsProviderProps {
  readonly children: ReactNode;
  readonly labels: Partial<HelpraLabels>;
}

export function HelpraLabelsProvider({ children, labels }: HelpraLabelsProviderProps) {
  const parent = useContext(HelpraLabelsContext);
  const value = useMemo<HelpraLabels>(() => ({ ...parent, ...labels }), [parent, labels]);
  return <HelpraLabelsContext.Provider value={value}>{children}</HelpraLabelsContext.Provider>;
}

export function useHelpraLabels(): HelpraLabels {
  return useContext(HelpraLabelsContext);
}
