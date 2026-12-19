# Play Console: ответы для раздела App content

Для Orbit 1.0.0 (`app.orbit.tracker`), production-сборка. Раздел в консоли:
**Policy and programs → App content** (в новой навигации — *Monitor and
improve → Policy → App content*). Ответы сверены с кодом 16.12.2026. Если
меняется что-то из блока «Что должно оставаться правдой» в конце, ответы надо
пересмотреть.

---

## 1. Privacy policy

- **URL:** `https://onyxsystems.ch/orbit/privacy/`
- Сначала опубликуй страницу (см. `legal/README.md`). Play проверяет, что URL
  открывается, это не PDF и что на странице указано название приложения.

## 2. App access

- **All functionality is available without any special access.**
- Почему: аккаунта нет. Код-пароль необязательный и задаётся самим
  пользователем; при первом запуске его нет, поэтому ревьюер увидит всё.

## 3. Ads

- **No, my app does not contain ads.**

## 4. Content rating (анкета IARC)

- **Email:** support@onyxsystems.ch (сюда придёт сертификат IARC).
- **Category:** *All Other App Types* (не игра, не соцсеть, не новости).
- Ответы:

| Вопрос | Ответ | Почему |
|---|---|---|
| Violence / blood / gore | No | — |
| Fear / horror | No | — |
| Sexuality, nudity, sexual content | No | Дневник оценок свиданий; сексуального контента нет ни в UI, ни в примерах |
| Language (profanity, crude humor) | No | Самый резкий текст — вердикт «Trust the ick and move on» |
| Controlled substances: references to alcohol | **Yes, references only** | Тип свидания «Drinks», в демо-данных «Wine bar downtown». Употребление не показывается и не поощряется |
| Tobacco / drugs | No | — |
| Gambling, simulated gambling | No | — |
| Users can interact or exchange content | **No** | Между пользователями ничего не передаётся, сети нет |
| Shares the user's current location | No | Доступа к геолокации нет |
| Allows purchase of digital goods | No | Пока бесплатно; если появится Orbit Plus, анкету нужно заполнить заново |
| Unrestricted internet access (browser) | No | Ссылки на политику открываются во внешнем браузере, не внутри приложения |
| Generates content with AI | No | Инсайты — детерминированные правила (`src/core/insightHeuristics.ts`), без модели |

- Ожидаемый результат: низкий рейтинг (PEGI 3–12 / Everyone–Teen, зависит от
  трактовки «alcohol reference»). Ограничение 18+ задаётся отдельно в разделе
  «Target audience», а не рейтингом.

## 5. Target audience and content

- **Target age groups:** только **18 and over**.
- **Could your store listing unintentionally appeal to children?** — No.
- Почему 18+, а не 16+: дневник свиданий; так приложение не попадает под
  программу Families и её дополнительные требования. В условиях использования
  тоже указано 18+.

## 6. Data safety

Главный вопрос: **Does your app collect or share any of the required user data
types? — No.**

После этого вопросы про шифрование при передаче и удаление данных не
задаются: Google показывает их только приложениям, которые собирают данные. В
листинге будет «No data collected» и «No data shared with third parties».

Почему «No» — по определениям Google:

- **Collect** у Google значит, что данные *передаются с устройства*. Обработка
  только на устройстве прямо указана как не входящая в сбор. Orbit ничего не
  передаёт, а у production-сборки для Android **нет разрешения INTERNET**
  (`app.config.ts`), так что передать данные технически невозможно.
- **Share** включает передачу в другое приложение на том же устройстве, но есть
  исключение для передачи по конкретному действию пользователя, когда он
  ожидает, что данные будут переданы. В Orbit таких случаев ровно три, все
  запускаются только кнопкой пользователя:
  - «Export my data»: системное меню «Поделиться», пользователь сам выбирает,
    куда отправить файл;
  - «Back up to a file»: то же меню «Поделиться», но файл зашифрован паролем
    пользователя (scrypt + AES-256-GCM); пароль нигде не хранится. «Restore
    from backup» только читает выбранный пользователем файл на устройстве;
  - «Send feedback» / «Send error details»: открывается почтовое приложение
    пользователя с письмом, которое можно прочитать и не отправлять.
- **Календарь** читается на устройстве и никуда не передаётся, значит это не
  сбор.
- **SDK.** В сборку попадает `firebase-messaging` (транзитивная зависимость
  `expo-notifications`). Orbit не инициализирует Firebase (нет
  `google-services.json`), push не используется, а разрешения
  `c2dm.permission.RECEIVE` и INTERNET в production удалены, так что SDK не
  может ничего отправить. Аналитики, рекламы и крэш-репортинга в
  зависимостях нет: это проверяет `store/__tests__/privacyGuard.test.ts`.

Если ревьюер Play сочтёт присутствие Firebase SDK противоречием, ответ такой:
SDK не инициализирован, сетевого разрешения нет, данные не передаются.

## 7. Advertising ID

- **Does your app use advertising ID? — No.**
- Разрешения `com.google.android.gms.permission.AD_ID` в манифесте нет; это
  тоже проверяет privacyGuard-тест.

## 8. Government apps

- **No.**

## 9. Financial features

- **My app doesn't provide any financial features.** Вопрос «Who paid?» — это
  заметка о свидании, а не финансовая функция.

## 10. Health apps

- По справке Google форму должны заполнить все разработчики. Отметь
  **«My app does not have any health features»**.
- Почему: шкала «Mood shift» — это оценка свидания, а не трекинг
  психического здоровья. Приложение не ставит диагнозов, не даёт медицинских
  советов и не использует Health Connect.

## 11. News apps

- **No.**

## 12. Другие поля консоли, которые стоит заполнить сразу

- **App category:** *Lifestyle*. Категория *Dating* рассчитана на сервисы
  знакомств, и пользователи будут ждать там анкеты и матчи.
- **Tags:** journal, self-improvement, relationships (выбор из списка в консоли).
- **Contact details:** email support@onyxsystems.ch, сайт
  https://onyxsystems.ch. Телефон необязателен, если не объявлен статус
  трейдера (R11).
- **Sensitive permissions:** отдельных деклараций не требуется. В production
  нет SMS, Call log, геолокации, доступа ко всем файлам, exact alarm и
  foreground service. Чтение календаря — обычное runtime-разрешение без
  декларации.

## Итоговые разрешения production-сборки

Заявленные приложением (`npx expo config --type introspect`, профиль production):

- `READ_CALENDAR`: подстановка из календаря, только если пользователь включил её
- `USE_BIOMETRIC`: разблокировка отпечатком или лицом
- `VIBRATE`
- `DETECT_SCREEN_CAPTURE` (Android 14+): системное, без запроса и без доступа к
  данным. `expo-screen-capture` при запуске подписывается на событие
  «сделан скриншот» и без этого разрешения роняет приложение. Не удалять.
- `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`, `WAKE_LOCK`: локальные
  напоминания (после перезагрузки их нужно перепланировать)
- разрешения бейджей лаунчеров (ShortcutBadger из `expo-notifications`): только
  значок с числом на иконке

Удалены (`tools:node="remove"`): `INTERNET`, `ACCESS_NETWORK_STATE`,
`c2dm.permission.RECEIVE`, `BIND_GET_INSTALL_REFERRER_SERVICE`,
`READ/WRITE_EXTERNAL_STORAGE`, `READ_MEDIA_IMAGES`, `WRITE_CALENDAR`,
`SYSTEM_ALERT_WINDOW`, `USE_FINGERPRINT`.

**Проверь на настоящей сборке.** Скачай AAB/APK production-сборки из EAS и
посмотри итоговый список, например в Play Console → *App bundle explorer* →
*Permissions*. Удалённых разрешений там быть не должно.

## Что должно оставаться правдой

Если что-то из этого меняется, пересмотри Data safety, анкету IARC, политику
(`legal/`) и листинг (`store/listing/`):

- нет сетевого кода и разрешения INTERNET в production;
- нет SDK аналитики, рекламы и крэш-репортинга (если появится Crashlytics или
  Sentry по M1, Data safety станет «Yes: Crash logs, Diagnostics»);
- нет покупок (Orbit Plus изменит IARC и потребует Payments profile);
- данные не уходят с устройства иначе как по явному действию пользователя.

---

Источники (проверено 16.12.2026):

- [Provide information for Google Play's Data safety section](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en): определения collect/share, исключение user-initiated action, пропуск вопросов при «No»
- [Health Content and Services](https://support.google.com/googleplay/android-developer/answer/16679511?hl=en): декларацию Health apps заполняют все разработчики
