workspace "tam" "Local model training workspace" {
  model {
    developer = person "Developer" "Trains and uses local models"
    tam = softwareSystem "tam" "Local dataset-to-model workflow" {
      studio = container "Studio" "Local dashboard" "Next.js"
      cli = container "CLI" "Command line interface" "Python"
      api = container "API server" "Local API" "FastAPI"
      services = container "Service layer" "Shared application operations" "Python"
      core = container "Training core" "Dataset loading, training and inference" "PyTorch and Pandas"
      storage = container "Local model storage" "Datasets, model weights and metadata" "Filesystem"
    }
    developer -> tam.studio "Uses"
    developer -> tam.cli "Uses"
    tam.studio -> tam.api "HTTP"
    tam.cli -> tam.services "Calls"
    tam.api -> tam.services "Calls"
    tam.services -> tam.core "Orchestrates"
    tam.core -> tam.storage "Reads and writes"
  }
  views {
    systemContext tam { include * autolayout lr }
    container tam { include * autolayout lr }
    styles { element "Person" { shape person } }
  }
}
