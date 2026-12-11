# Vosk (vosk-browser 0.0.8) — офлайн-распознавание речи

- `vosk.js` — сборка vosk-browser 0.0.8 (Apache-2.0).
- **Правка SOMON:** во встроенном воркере ошибка сохранения кэша модели в IndexedDB
  (`Failed to sync file system`) больше не прерывает загрузку — модель продолжает работать из памяти.
  Это нужно для браузеров и режимов, где IndexedDB недоступен или переполнен.
- `models/ru.tar.gz` — vosk-model-small-ru-0.22, `models/en.tar.gz` — vosk-model-small-en-us-0.15
  (alphacephei.com/vosk/models, Apache-2.0), переупакованы из .zip в .tar.gz без изменений содержимого.
