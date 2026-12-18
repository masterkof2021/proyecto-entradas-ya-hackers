# Validación de la preparación Azure

Fecha: 18 de diciembre de 2026. Validación local; no equivale a un despliegue exitoso en AKS.

| Comprobación | Resultado |
| --- | --- |
| Pruebas de manifiestos y controles de seguridad existentes | 12 pruebas aprobadas |
| TypeScript (`npm run typecheck`) | Aprobado |
| YAML de workflows (parser `yaml`, claves únicas) | Aprobado |
| Bash `-n` sobre provision, github-identity y deploy | Aprobado |
| kubeconform 0.8.0, esquemas estrictos Kubernetes 1.34.0 | 46 recursos válidos, 0 inválidos, 0 errores, 0 omitidos |
| Checkov 3.4.14, framework Kubernetes | 1497 comprobaciones aprobadas, 0 fallos, 16 omisiones por recurso documentadas, 0 errores de parsing |
| `git diff --check` | Sin errores de whitespace |

La muestra incluye seed de auth y staging de solo lectura. Las imágenes son referencias por digest de prueba, no imágenes publicadas. Las 16 omisiones Checkov corresponden a CKV_K8S_35 (interfaces de entorno existentes con secretKeyRef) y CKV_K8S_40 solo en PostgreSQL (UID 999 oficial). Consultar las justificaciones en los manifiestos y la guía; no se omitió todo el framework.

Evidencia local ignorada por Git: `.local/azure/checkov-final.json` y `.local/azure/validated-resources/`. Checkov contabiliza subrecursos además de documentos, por eso su resource_count (63) no coincide con los 46 objetos Kubernetes.

No ejecutado: construcción Docker y escaneos de imágenes en este equipo, porque Docker Desktop no estaba activo; autenticación/provisión Azure; validación server-side; instalación en AKS; prueba end-to-end pública; Tenable/CyberLens reales. El pipeline conserva esos bloqueos y debe producir sus informes reales antes de considerar aprobado el despliegue. No se han subido cambios a GitHub.
