export {
  detectNodePackageProject,
  detectSplitFolderFullstack,
  detectStandaloneNodeServer,
} from './nodeStrategies.js';

export {
  detectPythonPackageWebApp,
  detectPythonWebProject,
} from './pythonStrategies.js';

export {
  detectNonPythonOrBatProject,
  detectStaticHtmlProject,
} from './otherStrategies.js';
