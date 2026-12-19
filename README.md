# Student Planner — Raspored sati, rokovi, podsjetnici

**Autor:** Muhamed Karčić  
**Predmet:** Softversko inženjerstvo (4. razred gimnazije – IT smjer)  
**Zadatak:** 3. seminarski rad – Web aplikacija (HTML + CSS + JS) uz Firebase PaaS

## Kratak opis projekta
**Student Planner** je moderna responzivna web aplikacija tamne teme (*dark theme*) dizajnirana u stilu statističkog prozora (*statistic window*) s lebdećim animiranim karticama (`15px` razmaka između boxova). Omogućava prijavu putem **Google** računa koristeći **Firebase Authentication**.

Zaštićeni sadržaj je dostupan isključivo nakon uspješne prijave.

## Glavne funkcionalnosti
- **Firebase Autentifikacija:** Google Sign-In (`signInWithPopup`) i odjava (`signOut`)
- **Prikaz korisnika:** ime, email i avatar (ili inicijali) prijavljenog korisnika
- **Obaveze i rokovi (glavni fokus):** unos novih obaveza, predmeta, roka, tipa (`Obaveza`, `Rok`, `Podsjetnik`) i prioriteta (`Visok`, `Srednji`, `Nizak`), označavanje kao završeno putem *check* opcije, pretraga, filtriranje i brisanje
- **Statistika napretka:** KPI kartice (ukupno, završeno, uskoro ističe, današnji sati), kružni grafikon napretka i prikaz po kategorijama
- **Podsjetnici:** brzi unos podsjetnika i automatski pregled hitnih rokova
- **Raspored sati:** pregled, dodavanje i brisanje časova po danima (`Pon` – `Pet`)
- **Pohrana podataka:** Cloud Firestore po korisniku (`users/{uid}/tasks` i `users/{uid}/schedule`), uz automatski prelazak na `localStorage` ako Firestore nije uključen
- **Responzivnost:** prilagođeno za desktop, tablet i mobilne uređaje

## Tehnologije
- HTML5
- CSS3 (Grid, Flexbox, CSS varijable, animacije)
- Vanilla JavaScript (ES moduli, bez frameworka)
- Firebase v10.14.0 (Authentication + Cloud Firestore)

## Kako pokrenuti lokalno
1. Kloniraj ili preuzmi repozitorij:
   ```bash
   git clone <LINK_NA_TVOJ_REPO>
   cd "Student planner"
   ```
2. Kreiraj projekt u [Firebase konzoli](https://console.firebase.google.com).
3. Uključi **Authentication → Sign-in method → Google**.
4. U **Authentication → Settings → Authorized domains** dodaj `localhost` (i svoju GitHub Pages / Firebase Hosting domenu).
5. (Opcionalno, za cloud sinhronizaciju) Uključi **Cloud Firestore** i postavi pravila pristupa po korisniku:
   ```js
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /users/{userId}/{document=**} {
         allow read, write: if request.auth != null && request.auth.uid == userId;
       }
     }
   }
   ```
6. Otvori datoteku `firebase-config.js` i zamijeni placeholder vrijednosti podacima iz svog Firebase projekta.
7. Pokreni lokalni server (npr. **Live Server** ekstenzija u VS Code-u ili Python):
   ```bash
   python -m http.server 5500
   ```
8. Otvori `http://localhost:5500` u pregledniku.

## Live verzija
- **Live link (GitHub Pages):** https://consolesudo.github.io/Student-planner/
- **GitHub repozitorij:** https://github.com/consoleSudo/Student-planner

## Napomena za predaju
- Collaborator na GitHub repozitoriju: `gebiuslab.ba@gmail.com`
