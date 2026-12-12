/*
 * Contenido del currículum. Única fuente de datos de la web.
 * Origen: exportación PDF de LinkedIn (cvDiciembre2026.pdf).
 *
 * Los textos traducibles son objetos { es, en }; los que no cambian
 * entre idiomas (nombres de empresas, fechas) son texto normal.
 *
 * Cómo ampliar:
 *  - Una tarea nueva: añade una línea en `points` de la entrada.
 *  - Una entrada nueva (empleo, estudio…): copia un bloque { type: 'entry', … }.
 *  - Una revista nueva (p. ej. VOLUNTARIADO): copia un objeto de `magazines`
 *    con su `id`, `title`, `cover` y `blocks`. La calle, el índice y el
 *    contador se ajustan solos.
 *  - `intro`: entradilla de la revista. Sale en la calle, bajo el título, y
 *    dentro de la revista (página de editorial o al principio).
 *  - `summary` en una entrada: párrafo corto antes de la lista de tareas.
 *  - En una lista, un elemento puede ser texto o { name, note } (la nota sale
 *    debajo, en pequeño). La lista también admite una `note` general.
 *
 * Fechas: 'AAAA-MM'. end: null significa "actualidad".
 */

export const profile = {
  name: 'Carlos Sainz Sueiro',
  headline: {
    es: 'Business & Data Analyst Intern en Capgemini Invent',
    en: 'Business & Data Analyst Intern at Capgemini Invent',
  },
  role: 'Business & Data Analyst',
  location: { es: 'Madrid', en: 'Madrid, Spain' },
  // El correo se monta en el navegador para que los bots no lo lean del HTML.
  emailParts: ['carlossainz', 'unimatica.es'],
  linkedin: 'https://www.linkedin.com/in/carlosssainz/',
  github: 'https://github.com/carlosssainz',
  photo: 'img/carlos.jpg',
  cvPdf: 'cv-carlos-sainz.pdf',
  updated: '2026-12',
};

export const magazines = [
  {
    id: 'about',
    cover: 'profile',
    accent: '#6f7454',
    title: { es: 'Sobre mí', en: 'About' },
    editorial: false,
    intro: {
      es: 'Estudio Ingeniería Informática en la UPM y trabajo en Capgemini Invent. Desde 2020 también doy clases particulares.',
      en: 'I study Computer Engineering at UPM and work at Capgemini Invent. I have also been tutoring since 2020.',
    },
    subtitle: {
      es: 'Business & Data Analyst Intern · Madrid',
      en: 'Business & Data Analyst Intern · Madrid',
    },
    blocks: [
      {
        type: 'text',
        heading: { es: 'Hola', en: 'Hi' },
        paragraphs: [
          {
            es: 'Estudio Ingeniería Informática en la Universidad Politécnica de Madrid y trabajo como Business & Data Analyst Intern en Capgemini Invent.',
            en: 'I study Computer Engineering at Universidad Politécnica de Madrid and work as a Business & Data Analyst Intern at Capgemini Invent.',
          },
          {
            es: 'Antes estuve en ADIF como analista funcional. Desde 2020 doy clases particulares de matemáticas, física y química.',
            en: 'Before that I was a functional analyst at ADIF. I have been tutoring maths, physics and chemistry since 2020.',
          },
          {
            es: 'Termino el grado en enero de 2027. Hasta entonces lo compagino con las prácticas y con las clases.',
            en: 'I finish my degree in January 2027. Until then I combine it with the internship and the tutoring.',
          },
        ],
        now: {
          heading: { es: 'Ahora mismo', en: 'Right now' },
          items: [
            { label: { es: 'Prácticas en Capgemini Invent', en: 'Internship at Capgemini Invent' }, value: { es: 'desde sept. 2026', en: 'since Sep 2026' } },
            { label: { es: 'Grado en la UPM', en: 'Degree at UPM' }, value: { es: 'hasta ene. 2027', en: 'until Jan 2027' } },
            { label: { es: 'Clases particulares', en: 'Private tutoring' }, value: { es: 'desde 2020', en: 'since 2020' } },
          ],
        },
        facts: [
          { label: { es: 'Ciudad', en: 'Based in' }, value: { es: 'Madrid', en: 'Madrid' } },
          { label: { es: 'Español', en: 'Spanish' }, value: { es: 'Nativo', en: 'Native' } },
          { label: { es: 'Inglés', en: 'English' }, value: { es: 'Profesional completo', en: 'Full professional' } },
        ],
      },
    ],
  },

  {
    id: 'experience',
    cover: 'experience',
    accent: '#9a5b44',
    title: { es: 'Experiencia', en: 'Experience' },
    intro: {
      es: 'Este año he pasado por dos sitios. De febrero a julio estuve en ADIF como analista funcional, con las aplicaciones de formación sobre SAP. Desde septiembre estoy en Capgemini Invent, en proyectos para el sector financiero.',
      en: 'Two places this year. From February to July I was at ADIF as a functional analyst, working on the SAP-based training applications. Since September I have been at Capgemini Invent, on projects for the financial sector.',
    },
    blocks: [
      {
        type: 'entry',
        org: 'Capgemini Invent',
        role: { es: 'Business & Data Analyst Intern', en: 'Business & Data Analyst Intern' },
        start: '2026-09',
        end: null,
        place: { es: 'Madrid', en: 'Madrid' },
        summary: {
          es: 'Entré en septiembre de 2026. Trabajo en proyectos para el sector financiero, dentro de equipos de consultoría estratégica y tecnológica, y mi parte es sobre todo de análisis: datos, informes y seguimiento de procesos.',
          en: 'I joined in September 2026. I work on projects for the financial sector, in strategy and technology consulting teams, and my part is mostly analysis: data, reports and process tracking.',
        },
        points: [
          {
            es: 'Iniciativas estratégicas y operativas dentro de proyectos para el sector financiero.',
            en: 'Strategic and operational initiatives in projects for the financial sector.',
          },
          {
            es: 'Análisis de datos y modelado de información: informes de negocio y extracción de conclusiones.',
            en: 'Data analysis and information modelling: business reports and findings.',
          },
          {
            es: 'Análisis financiero y operativo enfocado en riesgos, procesos de negocio y marco regulatorio.',
            en: 'Financial and operational analysis focused on risk, business processes and regulation.',
          },
          {
            es: 'Trabajo en equipos multidisciplinares de consultoría estratégica y tecnológica.',
            en: 'Work in multidisciplinary strategy and technology consulting teams.',
          },
          {
            es: 'Soporte analítico para la optimización y el seguimiento de procesos.',
            en: 'Analytical support for process optimisation and tracking.',
          },
        ],
      },
      {
        type: 'entry',
        org: 'ADIF',
        role: { es: 'Analista Funcional IT', en: 'IT Functional Analyst' },
        start: '2026-02',
        end: '2026-07',
        place: { es: 'Madrid', en: 'Madrid' },
        summary: {
          es: 'Análisis funcional y modernización del ecosistema SAP de aplicaciones de formación corporativa.',
          en: 'Functional analysis and modernisation of the SAP ecosystem of corporate training applications.',
        },
        points: [
          {
            es: 'Auditoría y reestructuración de perfiles y permisos de usuario (RBAC): detección de brechas de seguridad y propuesta de reasignación según las necesidades de cada centro.',
            en: 'Audit and restructuring of user profiles and permissions (RBAC): found security gaps and proposed reassignments based on what each centre needed.',
          },
          {
            es: 'Análisis funcional y documentación técnica: casos de uso, diagramas de contexto, especificaciones, modelado UML y definición de objetos del sistema y sus relaciones.',
            en: 'Functional analysis and technical documentation: use cases, context diagrams, specifications, UML models and system objects and their relationships.',
          },
          {
            es: 'Reporte y seguimiento de incidencias, con propuestas de mejora coordinadas con el equipo de desarrollo.',
            en: 'Issue reporting and tracking, with improvement proposals coordinated with the development team.',
          },
          {
            es: 'Diseño y prototipado UX/UI: rediseño de la app de formación (React, Tailwind), validado por el equipo.',
            en: 'UX/UI design and prototyping: redesign of the training app (React, Tailwind), validated by the team.',
          },
          {
            es: 'Calidad del dato: detección de discrepancias y mejora de la información en informes y aplicaciones.',
            en: 'Data quality: spotted discrepancies and improved the information in reports and applications.',
          },
        ],
      },
    ],
  },

  {
    id: 'teaching',
    cover: 'teaching',
    accent: '#56677a',
    title: { es: 'Docencia', en: 'Teaching' },
    intro: {
      es: 'Doy clases particulares desde 2020, sobre todo de matemáticas, física y química, a alumnos de universidad y de Bachillerato. A principios de 2026 cubrí una sustitución de Física en The English Montessori School.',
      en: 'I have been tutoring since 2020, mostly maths, physics and chemistry, for university and high-school students. In early 2026 I covered a Physics substitution at The English Montessori School.',
    },
    blocks: [
      {
        type: 'entry',
        org: { es: 'Clases particulares', en: 'Private tutoring' },
        role: {
          es: 'Profesor particular de Matemáticas, Física y Química',
          en: 'Maths, Physics and Chemistry tutor',
        },
        start: '2020-09',
        end: null,
        place: { es: 'Madrid', en: 'Madrid' },
        summary: {
          es: 'Llevo desde septiembre de 2020 dando clases particulares en Madrid. Es lo que más tiempo llevo haciendo.',
          en: 'I have been tutoring in Madrid since September 2020. It is the thing I have been doing the longest.',
        },
        points: [
          {
            es: 'Alumnos de universidad y de Bachillerato nacional e internacional (IB).',
            en: 'University students and high-school students, national and International Baccalaureate (IB).',
          },
          {
            es: 'Preparación de las pruebas PCE (UNEDasiss).',
            en: 'Preparation for the PCE exams (UNEDasiss).',
          },
          {
            es: 'Materias: Matemáticas, Física, Química, Cálculo y Matemática Discreta.',
            en: 'Subjects: Maths, Physics, Chemistry, Calculus and Discrete Maths.',
          },
        ],
      },
      {
        type: 'entry',
        org: 'The English Montessori School',
        role: {
          es: 'Profesor sustituto de Física (2.º Bachillerato)',
          en: 'Substitute Physics teacher (final year of Bachillerato)',
        },
        start: '2026-01',
        end: '2026-03',
        place: { es: 'Moncloa-Aravaca, Madrid', en: 'Moncloa-Aravaca, Madrid' },
        summary: {
          es: 'Una sustitución de tres meses, de enero a marzo de 2026, dando Física al curso de 2.º de Bachillerato.',
          en: 'A three-month cover, from January to March 2026, teaching Physics to the final-year Bachillerato class.',
        },
        points: [
          {
            es: 'Clases de Física en 2.º de Bachillerato.',
            en: 'Physics classes for the final year of Bachillerato.',
          },
          {
            es: 'Preparación de las pruebas PCE (UNEDasiss).',
            en: 'Preparation for the PCE exams (UNEDasiss).',
          },
        ],
      },
    ],
  },

  {
    id: 'education',
    cover: 'education',
    accent: '#3f5f4f',
    title: { es: 'Educación', en: 'Education' },
    intro: {
      es: 'Estudio el Grado en Ingeniería Informática en la Universidad Politécnica de Madrid; lo termino en enero de 2027. Antes hice el Bachillerato Científico-Tecnológico, en programa bilingüe, en el IES Calatalifa.',
      en: 'I am finishing a degree in Computer Engineering at Universidad Politécnica de Madrid, due in January 2027. Before that I did the science and technology Bachillerato, in a bilingual programme, at IES Calatalifa.',
    },
    blocks: [
      {
        type: 'entry',
        org: 'Universidad Politécnica de Madrid',
        short: 'UPM',
        role: {
          es: 'Grado en Ingeniería Informática',
          en: "Bachelor's degree in Computer Engineering",
        },
        start: '2021-09',
        end: '2027-01',
        place: { es: 'Madrid', en: 'Madrid' },
        summary: {
          es: 'Grado en Ingeniería Informática (Computer Science). Lo empecé en septiembre de 2021 y lo termino en enero de 2027.',
          en: 'Computer Engineering degree (Computer Science). I started in September 2021 and finish in January 2027.',
        },
        points: [
          {
            es: 'Lo compagino con las prácticas en Capgemini Invent y con las clases particulares.',
            en: 'I combine it with the internship at Capgemini Invent and with tutoring.',
          },
        ],
      },
      {
        type: 'entry',
        org: 'IES Calatalifa',
        role: {
          es: 'Bachillerato Científico-Tecnológico (programa bilingüe)',
          en: 'Bachillerato, science and technology track (bilingual programme)',
        },
        summary: {
          es: 'Aquí hice el Bachillerato, en la rama científico-tecnológica y dentro del programa bilingüe.',
          en: 'I did my Bachillerato here, on the science and technology track and in the bilingual programme.',
        },
        points: [],
      },
    ],
  },

  {
    id: 'skills',
    cover: 'skills',
    accent: '#a5823f',
    title: { es: 'Aptitudes', en: 'Skills' },
    intro: {
      es: 'Lo que uso en el día a día y lo que he ido tocando en el trabajo. Sin porcentajes ni estrellas: solo la lista.',
      en: 'What I use day to day and what I have picked up at work. No percentages or stars, just the list.',
    },
    blocks: [
      {
        type: 'list',
        heading: { es: 'Aptitudes principales', en: 'Main skills' },
        note: { es: 'Las tres que tengo destacadas en LinkedIn.', en: 'The three I list as top skills on LinkedIn.' },
        items: ['Claude Code', 'Claude Cowork', { es: 'Estructuras de datos', en: 'Data structures' }],
      },
      {
        type: 'list',
        heading: { es: 'Certificaciones', en: 'Certifications' },
        items: [{ name: 'CCNA: Introduction to Networks', note: { es: 'Cisco Networking Academy', en: 'Cisco Networking Academy' } }],
      },
      {
        type: 'list',
        heading: { es: 'Usado en el trabajo', en: 'Used at work' },
        items: [
          { name: { es: 'Análisis de datos', en: 'Data analysis' }, note: { es: 'Capgemini Invent · informes y modelado de información', en: 'Capgemini Invent · reports and information modelling' } },
          { name: 'SAP', note: { es: 'ADIF · aplicaciones de formación', en: 'ADIF · training applications' } },
          { name: 'UML', note: { es: 'ADIF · documentación funcional', en: 'ADIF · functional documentation' } },
          { name: 'RBAC', note: { es: 'ADIF · auditoría de perfiles y permisos', en: 'ADIF · audit of profiles and permissions' } },
          { name: 'React · Tailwind', note: { es: 'ADIF · prototipo de la app de formación', en: 'ADIF · prototype of the training app' } },
        ],
      },
      {
        type: 'list',
        heading: { es: 'Idiomas', en: 'Languages' },
        items: [
          { es: 'Español — nativo', en: 'Spanish — native' },
          { name: { es: 'Inglés — profesional completo', en: 'English — full professional' }, note: { es: 'Bachillerato en programa bilingüe', en: 'Bilingual programme at school' } },
        ],
      },
    ],
  },

  {
    id: 'contact',
    cover: 'contact',
    accent: '#3b3a36',
    title: { es: 'Contacto', en: 'Contact' },
    editorial: false,
    intro: {
      es: 'Lo más rápido es el correo. También estoy en LinkedIn y en GitHub.',
      en: 'Email is the quickest way. I am also on LinkedIn and GitHub.',
    },
    subtitle: { es: 'Email · LinkedIn · GitHub', en: 'Email · LinkedIn · GitHub' },
    blocks: [
      {
        type: 'contact',
        note: {
          es: 'Si es por trabajo o por clases particulares, escríbeme por correo o por LinkedIn y te contesto en cuanto pueda.',
          en: 'Whether it is about work or tutoring, write to me by email or on LinkedIn and I will reply as soon as I can.',
        },
      },
    ],
  },
];

/* Textos de la interfaz */
export const ui = {
  es: {
    index: 'Índice',
    contact: 'Contacto',
    themeDay: 'Cambiar a modo noche',
    themeNight: 'Cambiar a modo día',
    langSwitch: 'Ver en inglés',
    hint: 'Desplázate para ir a la siguiente',
    hintTouch: 'Desliza para ir a la siguiente',
    hintFallback: 'Elige una revista para abrirla',
    close: 'Cerrar',
    prev: 'Página anterior',
    next: 'Página siguiente',
    page: 'Página',
    pages: 'Págs.',
    of: 'de',
    contents: 'En esta revista',
    nextMagazine: 'Siguiente revista',
    present: 'actualidad',
    months: ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sept.', 'oct.', 'nov.', 'dic.'],
    email: 'Email',
    downloadCv: 'Descargar CV (PDF)',
    edition: 'Diciembre 2026',
    location: 'Madrid',
    skip: 'Ir al contenido',
    loading: 'Cargando',
    notes: 'Notas',
    editorial: 'En esta revista',
    timeline: 'Cronología',
    open: 'Abrir',
    clickToOpen: 'Haz clic para abrirla',
    tapToOpen: 'Toca para abrirla',
    pageHint: 'Haz clic o arrastra la esquina para pasar la página',
    pageHintTouch: 'Desliza para pasar la página',
    soundOn: 'Silenciar sonido',
    soundOff: 'Activar sonido',
    motion: 'Animaciones',
    motionOn: 'Desactivar animaciones',
    motionOff: 'Activar animaciones',
    magazinesLabel: 'Revistas',
  },
  en: {
    index: 'Index',
    contact: 'Contact',
    themeDay: 'Switch to night mode',
    themeNight: 'Switch to day mode',
    langSwitch: 'Ver en español',
    hint: 'Scroll for the next one',
    hintTouch: 'Swipe for the next one',
    hintFallback: 'Pick a magazine to open it',
    close: 'Close',
    prev: 'Previous page',
    next: 'Next page',
    page: 'Page',
    pages: 'Pages',
    of: 'of',
    contents: 'In this issue',
    nextMagazine: 'Next magazine',
    present: 'present',
    months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    email: 'Email',
    downloadCv: 'Download CV (PDF)',
    edition: 'December 2026',
    location: 'Madrid',
    skip: 'Skip to content',
    loading: 'Loading',
    notes: 'Notes',
    editorial: 'In this issue',
    timeline: 'Timeline',
    open: 'Open',
    clickToOpen: 'Click to open it',
    tapToOpen: 'Tap to open it',
    pageHint: 'Click or drag the corner to turn the page',
    pageHintTouch: 'Swipe to turn the page',
    soundOn: 'Mute sound',
    soundOff: 'Turn sound on',
    motion: 'Animations',
    motionOn: 'Turn animations off',
    motionOff: 'Turn animations on',
    magazinesLabel: 'Magazines',
  },
};
