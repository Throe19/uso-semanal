# uso-semanal

Mod para Claude Code: muestra sobre el cuadro de texto tu uso del plan semanal en 7 tramos (un día cada uno, contados desde el reinicio semanal) y el límite de 5 horas. Verde si vas dentro de lo que corresponde, naranjo si te pasaste por menos de 10 puntos y rojo desde 10.

Requiere Claude Code actualizado (probado en 2.1.337) y un plan con límites semanales.

## Instalar

En una sesión de Claude Code en la terminal:

```
/plugin install uso-semanal --marketplace Throe19/uso-semanal
```

Responde `y` para agregar el marketplace, elige el alcance de usuario y abre una sesión nueva.

## Desactivar o quitar

```
claude plugin disable uso-semanal@mods-locales
claude plugin enable uso-semanal@mods-locales
claude plugin uninstall uso-semanal@mods-locales
```
