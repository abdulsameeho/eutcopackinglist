# EUTCO Packing List Manager v2

## What's changed
- Customer/company names are stored in a cloud dropdown and can be reused.
- Model catalogue includes model, part number, country of origin, description and total model quantity.
- Handling unit types: Pallet, Package, Crate and Loose.
- Every handling unit can be edited with length, width, height and weight.
- Volume weight is calculated as `L × W × H ÷ 6000` (dimensions in cm).
- CBM is calculated as `L × W × H ÷ 1,000,000` (dimensions in cm).
- Multiple saved packing lists have a separate list page with open/edit/delete.
- Cloud database plus email/password sign-in allows access from laptop and mobile using the same account.

## Important: cloud setup is required once
This version uses Firebase Authentication + Cloud Firestore. It does not use browser-only localStorage for the main records.

### 1. Create a Firebase project
1. Open https://console.firebase.google.com/ and sign in with a Google account.
2. Click **Add project**, name it (for example `eutco-packing-list`), and finish setup.
3. In the project overview, click the Web icon `</>` to register a web app. Give it a name such as `EUTCO Packing List`.
4. Firebase displays a `firebaseConfig` object. Copy the values.

### 2. Enable email/password sign-in
1. In Firebase Console, open **Authentication** → **Get started**.
2. Open **Sign-in method** → **Email/Password**.
3. Enable Email/Password and save.

### 3. Create Firestore database
1. Open **Firestore Database** → **Create database**.
2. Choose production mode and select a region close to your operation (for example a region available in the Middle East).
3. After creation, open the **Rules** tab and replace the rules with the rules below, then click **Publish**.

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

These rules ensure a signed-in user can only access their own records. Do not use open public rules such as `allow read, write: if true`.

### 4. Add your Firebase config
1. Open `app.js` in VS Code.
2. At the top, replace the six `PASTE_...` values inside `firebaseConfig` with the values from your Firebase web app.
3. Save the file.

### 5. Run the app
Because Firebase is loaded from the internet, run this through a local web server rather than opening `index.html` directly.
- In VS Code, install the **Live Server** extension.
- Right-click `index.html` → **Open with Live Server**.
- For public use, upload the three files (`index.html`, `app.js`, `styles.css`) to your GitHub repository and enable GitHub Pages. Use HTTPS.

### 6. Use it on laptop and mobile
1. Open the deployed HTTPS website on your laptop.
2. Create an account using your work email and a password.
3. Open the same website on your mobile.
4. Sign in using the exact same email/password.
5. Both devices will load the same Firestore packing lists. Save after editing to sync changes.

## Data entry workflow
1. Create a packing list.
2. Add a company once using **Save company to dropdown**. Next time choose it from the dropdown.
3. Add each model once and enter its total shipment quantity.
4. Add a handling unit type (Pallet / Package / Crate / Loose).
5. Enter dimensions in centimetres and weight in kg.
6. Add model lines and enter how many pieces of each model are inside that handling unit.
7. Save. Open **Packing lists** to reopen and edit an existing record.

## Notes / limitations
- Package line quantities are allocations of the model totals. The app currently shows the model's declared total quantity and the sum of all package line quantities separately; check that they match before finalizing.
- Volume weight formula assumes centimetres and divisor 6000. CBM is calculated from the same dimensions.
- This is a client-side app. Protect access with Firebase Authentication and the Firestore rules above. Restrict account creation to authorized staff if the app is deployed for company-wide use.
- Keep periodic JSON/CSV exports as backups.


## V2.1 interface updates
- Removed duplicate Save, New list, and Packing lists controls. The header has one New packing list and one Packing lists action; the editor has one Save packing list action at the bottom.
- Model catalogue displays allocated quantity, remaining quantity, and a live status: Matched, Missing N pcs, or Over by N pcs.
- Package contents and per-model quantities appear before dimensions and weight.
- A selected company can be removed from the saved-company dropdown. Existing packing lists retain the customer text already recorded.
- Header cloud indicator says Cloud: connecting / connected / unavailable / signed out. Hover over it to see the underlying connection error when unavailable. Connection errors usually require checking internet access, Firebase configuration, authentication, or Firestore rules.
