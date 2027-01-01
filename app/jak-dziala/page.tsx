import type { Metadata } from "next";
import Link from "next/link";
import { PublicShell } from "@/components/landing/public-shell";

export const metadata: Metadata = {
  title: "Jak działa ocena zawodników w FORMA",
  description:
    "Jak działa FORMA: konspekty treningowe, szybka ocena zawodników po treningu, ankiety samopoczucia, asystent AI i historia zawodnika w klubie piłkarskim.",
  alternates: { canonical: "/jak-dziala" },
};

export default function HowItWorksPage() {
  return (
    <PublicShell eyebrow="Dla odwiedzających" title="Jak działa Forma">
      <p className="text-base leading-7">
        Forma jest narzędziem klubowym. Po treningu trener zapisuje, czy zawodnik funkcjonował słabiej niż zwykle,
        typowo, czy powyżej siebie. Wynik zostaje przy tej osobie. Serwis nie układa rankingu drużyny i nie wystawia
        noty na tle rocznika.
      </p>
      <h2 className="font-heading text-2xl tracking-tight text-foreground">Co robi klub</h2>
      <p>
        Administrator klubu zakłada zespoły, wprowadza skład i zaprasza trenerów. Każdy klub widzi własne dane.
        Konto sztabu jest imienne. Trener ocenia zespoły, do których został przypisany. Koordynator sprawdza,
        czy oceny w jego obszarze w ogóle powstają, i prowadzi bibliotekę ćwiczeń oraz szablonów klubu.
      </p>
      <h2 className="font-heading text-2xl tracking-tight text-foreground">Konspekt</h2>
      <p>
        Przed treningiem trener może ułożyć konspekt. Zajęcia mają trzy części: wstępną, główną i końcową. Każde
        ćwiczenie ma opis, wskazówki, czas i schemat, który trener układa w edytorze: zawodnicy, stożki, bramki
        i drabinki na boisku oraz linie podania, prowadzenia i biegu. Konspekt zapisuje się sam w trakcie pisania.
      </p>
      <p>
        Ćwiczenia można brać z biblioteki klubu, a dobry konspekt zapisać jako szablon i wczytać przy kolejnym
        treningu. Konspekt da się też zaimportować z pliku Word, PDF albo ze zdjęcia kartki. Forma układa go
        w swój format, a trener poprawia szczegóły. Gotowy konspekt można wydrukować albo zapisać jako PDF,
        w układzie Formy albo w układzie PZPN. Profil PZPN włącza administrator klubu. Po treningu trener zaznacza,
        czy cel konspektu został osiągnięty: tak, częściowo albo nie, i może zapisać krótkie wnioski.
      </p>
      <h2 className="font-heading text-2xl tracking-tight text-foreground">Co robi trener po jednostce</h2>
      <ol className="list-decimal space-y-2 pl-5">
        <li>Zamyka trening: data, godzina, zespół i trener prowadzący.</li>
        <li>Przechodzi skład po jednym nazwisku. Wybiera minus, zero, plus albo nieobecność.</li>
        <li>Nieobecność oznacza osobno: nieusprawiedliwiona, usprawiedliwiona, choroba albo kontuzja.</li>
        <li>Może wysłać ankietę. Bez ankiety trening też da się zamknąć.</li>
      </ol>
      <h2 className="font-heading text-2xl tracking-tight text-foreground">Ankieta</h2>
      <p>
        Zawodnik nie zakłada konta, żeby być ocenionym. Jeśli trener wyśle ankietę, zawodnik albo rodzic dostaje
        link do czterech krótkich pytań: jak bardzo jest zmęczony, jak się czuł, czy trening sprawił mu radość
        i czy czuł się częścią drużyny. Link jest jednorazowy, działa przez dobę i prowadzi do tej jednej
        jednostki, a nie do profilu w serwisie. Brak odpowiedzi nie zamienia się w zero i nie obniża oceny.
      </p>
      <p>
        Młodsze dzieci dostają prostszą wersję z obrazkami, starsi zawodnicy skalę od 1 do 5. Wersję dobiera wiek
        zawodnika, a administrator klubu może ją zmienić dla drużyny.
      </p>
      <h2 className="font-heading text-2xl tracking-tight text-foreground">Asystent</h2>
      <p>
        W panelu działa asystent. Wie, w jakiej roli jest użytkownik, podpowiada, gdzie co jest, i od razu prowadzi
        na właściwy ekran. Wyszukuje treningi i zawodników po dacie, drużynie albo nazwisku. Trening albo zawodników
        zakłada dopiero po potwierdzeniu, a wklejoną listę z Excela zamienia w skład bez przepisywania.
      </p>
      <p>
        Asystent AI korzysta z usługi Azure OpenAI firmy Microsoft. Dane są przechowywane w Unii Europejskiej,
        a samo generowanie odpowiedzi może odbywać się w centrach danych Microsoftu poza UE. Treści nie są używane
        do trenowania modeli. Imiona i nazwiska zawodników są przed wysłaniem zastępowane znacznikami. Listy
        zawodników wklejane w formacie importu są rozpoznawane w przeglądarce i nie trafiają do AI.
      </p>
      <h2 className="font-heading text-2xl tracking-tight text-foreground">Czego Forma nie robi</h2>
      <p>
        Nie stawia diagnozy medycznej, nie dobiera leczenia i nie zastępuje rozmowy trenera z zawodnikiem.
        Seria minusów albo wysokie zmęczenie jest sygnałem do sprawdzenia. Powód tego sygnału ustala klub.
        Podgląd oceny na stronie głównej jest demonstracją. Nie zapisuje wymyślonego składu na serwerze.
      </p>
      <p>
        Działającą skalę można przejść na stronie głównej. Zasady konta i danych opisują{" "}
        <Link href="/regulamin" className="text-foreground underline underline-offset-4">regulamin</Link>,{" "}
        <Link href="/polityka-prywatnosci" className="text-foreground underline underline-offset-4">polityka prywatności</Link>{" "}
        i{" "}
        <Link href="/rodo" className="text-foreground underline underline-offset-4">klauzula RODO</Link>.
      </p>
    </PublicShell>
  );
}